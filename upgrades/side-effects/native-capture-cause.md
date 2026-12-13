# Side-Effects Review — a short native capture read logs its cause

**Version / slug:** `native-capture-cause`

**Change class:** correction — corrects: observed: on the 12 Dec 2026 Studio main check (08:31 PT) native-capture-receiver failed its first pass with "The downloaded archive is empty", and the capture reader's exit code, signal and byte count were discarded, so the cause could not be named — surface: NativeCaptureSource.read

## Summary of the change

- `src/import/nativeCaptureSource.ts`, `read`: the reader child's close now keeps its exit code and signal (and a spawn error's code), and the stream counts the bytes it yields. When the read ends with a failed exit, or with a byte count other than the expected size, one line goes to the log: `[native-capture] read ended short: exit=<code> signal=<signal> spawnError=<code> bytes=<n> expected=<size>`. Then the same error is thrown as before (`capture-file-unavailable` on a failed exit; otherwise the stream ends and the archive stage refuses it as before).
- `tests/unit/native-capture-source-short-read.test.ts` (macOS only, like the receiver test): a size mismatch still throws `capture-file-unavailable` and logs exit 65 with byte counts and no capture id; a whole read logs nothing.

Harm prevented: a first-pass failure (and, for a user, a failed history import) whose cause cannot be found, because the reader's exit was reduced to pass/fail and its output size was never recorded.

## Decision points
- **No behaviour change:** the same error, at the same point, for the same inputs. The helper's other proposal (turn an exit-0 empty read into `capture-file-unavailable`) was left out, because it would change which error the import shows.
- **No private data:** fixed field names, numbers and an errno code only. No capture id, path or file content.
- **Coverage is completed drains:** the line is written when the reader's output is read to its end. A stdout read error or an early cancellation can end the stream before it, and is not covered (Identity's read).
- **stderr stays ignored:** capturing the Python reader's stderr would change the child's stdio; not needed to tell an exit 65 from an exit 0 empty read.

## Self-action
unbounded-self-action: closed. One log line on a failure path.

## Signal vs authority
No change: the log line decides nothing.

## Multi-machine posture
Local to the machine reading the capture.

## Rollback cost
Revert the commit.

## Seen before

Searched: native-capture | archive is empty | capture-file-unavailable (src/import, tests, this week's cars and ledger)
Found: today's graph-transport-cause and origin-hold-log cars (fixed labels for a failure's cause, never its text)
Differs: this one names a child process's exit and byte count at the capture reader.

## Second-pass review

**Reviewer:** Identity and Security Levels, an independent session that wrote none of this change, 12 Dec 2026 16:11 PT: CONCUR on exact tree 74759275.

> The log contains only child result codes, signal and transfer byte counts. It reads no exception message, child stderr, capture ID, path or body. The generator yields the same chunks, preserves cleanup and the nonzero-exit error, and a zero-exit size mismatch is still handled by the existing downstream size check. A stdout iterator error or early cancellation can skip this log, so describe coverage as completed drains.
