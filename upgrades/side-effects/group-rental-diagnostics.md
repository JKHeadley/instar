# Side-Effects Review — Rental Controller Diagnostics

**Version / slug:** `group-rental-diagnostics`
**Change class:** correction — corrects: observed: a failed rental left no diagnostic record of controller timing or helper exit — surface: local verification rental diagnostics

## What this composition holds

One split run stopped about three minutes after guest launch. No helper exit code or controller status survived. The team could confirm the guest started but could not determine why the run ended.

## Decision points

On child close the worker records the exit code, signal, elapsed milliseconds and whether it reached the run phase. The coordinator records the allowed operation or unknown, response status, elapsed time, stage and a fixed reason code. Socket timeout, close, size and framing problems have separate codes. No raw errors, keys, paths, request contents, reports or output streams are copied into the rows.

## Self-action

Each side appends locally to state/local-verify/rental-diagnostics.jsonl with owner-only access. The next row starts a fresh file when it would exceed one MiB. A missing directory, unsafe file or write error leaves the decision untouched. The small synchronous write can add disk latency.

## Class-Closure Declaration

The existing child close event and controller request supply the measurements. There is no new timer, retry, order or background job. A process killed before it writes may leave no row.

## Signal vs authority

The record explains the process exit or controller response. Exit zero can accompany an invalid final packet. Only the existing verification checks can grant credit. A diagnostic row can never grant it.

## Multi-machine posture

The worker and coordinator keep separate local logs. The verifier changes, so update the coordinator and both workers together. No wire format changes.

## Team posture

No new API exposes the diagnostic file. The local account can read it. The file is never synchronized or sent to another machine.

## Rollback cost

Restore matching earlier builds on the three machines. Existing private files remain available for investigation and require no migration.

## Related work

The temporary diagnostic launcher for the next run is separate. The product does not retry a failed exchange in this change.

## Second-pass review

**simplestRobustRoute** Record fixed fields where the exit and HTTP outcome are known. The shared writer bounds both files without a new service or a change to the protocol.

**Reviewer:** Throughput reviewed b07a74c9 against 003fec91 and checked file permissions, rollover and unavailable paths. The review distinguished a process exit from a valid final packet.

## Constitutional review

The review found that a missing directory, failed write or sudden process termination can still leave no evidence. The diagnostic file is best effort. The run already has its own success and failure reporting. Making a write mandatory would create another way for a test run to fail. A missing row must be treated as unknown.
