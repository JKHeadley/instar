# Side-effects review for inbox responsiveness and HTTP request starts

**Date** 2026-11-28
**Author** Echo
**Tier** 1. The changes are reversible by reverting the code.
**Second pass** The change does not alter admission, dispatch, lifecycle, or ownership authority.

## Summary of the change

The message store reads inbox files in asynchronous batches of 16. The HTTP server keeps a 128-entry in-memory trace of selected request starts and includes it in the authenticated health response when requested. The awareness registry teaches the readback to new and existing agents.

## Decision-point inventory

- Inbox listing starts an asynchronous scan. A missing store returns an empty inbox; unreadable or corrupt envelope files are skipped.
- Existing recipient selection, filter, ordering, offset and limit logic remains in the same query method.
- The HTTP trace records allowlisted method and route keys. Only a valid configured bearer credential and the explicit health query can read it.

## 1. Over-block

The change adds no blocking authority. An inaccessible directory remains an inbox error. A file removed during the scan is skipped.

## 2. Under-block

Outbox and dead-letter queries use separate readers. Parsing large bodies still uses CPU, and separate requests can overlap. A route outside the fixed list or a server restart can leave the trace without a matching record.

## 3. Level-of-abstraction fit

The message store owns file I/O. The HTTP server owns request timing and reuses the existing fixed-capacity ring buffer.

## 4. Signal vs authority compliance

[Signal vs authority](../../docs/signal-vs-authority.md) applies to the trace as diagnostic evidence. A trace entry cannot change access, failover, or routing decisions.

## 5. Interactions

The asynchronous scan sees atomic envelope replacements at the time each file is opened. It performs no writes, acquisition, or cleanup. The trace runs after authentication and records before inbox disk I/O.

## 6. External surfaces

An opt-in authenticated health field adds route timing. Inbox JSON shape and delivery lookup remain the same. The inbox handler may take longer to produce its own result on fast local disks while allowing other requests to make progress.

## 6b. Operator-surface quality

The trace stores a process-relative time and its wall-clock origin for correlation. Public health responses omit the trace.

## 6c. Delight the user

The operator can continue checking the machine and its other services while the inbox is waiting for disk.

## 7. Multi-machine posture

Each trace stays in the process that handled the request. The inbox uses each server's existing local store. No replication or notification behavior is added.

## 8. Rollback cost

Revert the code and install the resulting build at a normal update boundary. No envelope migration or state repair is needed.

## Class-Closure Declaration

The inbox work addresses synchronous directory and per-envelope reads in the inbox query. The trace records the selected route starts for the current incident and does not claim to identify the route in historical captures.

## Evidence

The focused suites passed 60 unit, 75 integration, and 95 lifecycle tests. The lifecycle fixture holds the inbox directory read open while health reports the route through a second HTTP request. Public health omits the trace. The unit fixture checks that the inbox uses an asynchronous directory read and skips corrupt files.

## Second-pass review

**Reviewer:** Codex inbox_review

Concur with the review of 3564c0ef2212ed54336f3e58f453c98cb99441ff against 3c1501ac1a064d142bac502802d3c0fcec0c88ba. The reviewer examined all 12 changed paths and found no blocking defects. This binding commit removes the report's Markdown hard-break spaces and adds review evidence and release text. The operational code and test blobs are identical to the reviewed commit.

## Skipped inbox envelopes

The inbox counts file-read or JSON parse failures and logs one warning when the count first becomes nonzero or changes. A clean scan resets the count. The warning contains only the count and fixed text. Repeated reads of an unchanged degraded inbox avoid diagnostic writes to disk. The skip annotation points to this aggregate warning, and the silent-fallback limit stays at 493.

The verifier found the missing diagnostic on the refreshed head, separately from the earlier test fixture failures. The regression checks both the fallback ratchet and the count-only warning while verifying the valid envelope still returns. Codex inbox_review independently read the correction and concurred on the source and fixture.

## Health callers without a query object

The shared integration suite exposed that some authenticated health callers provide no query object. The readback now checks that tracing is wired and reads the optional query safely. A configured valid bearer credential and explicit query value are still required to get request starts. The default health payload remains available without either tracing or a query object.
