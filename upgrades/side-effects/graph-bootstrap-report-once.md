# Side-Effects Review — Conversations start-up warning once per cause and machine

**Version / slug:** `graph-bootstrap-report-once`
**Date:** `2026-11-28`
**Author:** `echo (Telegram Parity, at the Chief of Staff's request after the Studio's warning list filled with one repeated Conversations warning)`
**Second-pass reviewer:** `independent read-only reviewer (see the Second-pass review section)`

## Summary of the change

`src/server/ConversationGraphDefault.ts`: only the discovery round's report goes through `reportDiscovery()`, called once after each round with every failing peer (one entry lists all newly failing peers, so two reports never share the reporter's millisecond persistence key), throttled by `createReportThrottle()` (once per key per `GRAPH_DEFAULT_REPORT_WINDOW_MS`, 15 minutes, monotonic clock, at most 256 keys, oldest forgotten first) with `discoveryReportKey(reason, machineId, refused)`; the impact names the machine and whether it refused. Every other `report()` call is unchanged and unthrottled. `src/commands/server.ts`: the boot `restore()` catch records `restoreFailureCode(error)`: only an exact member of `GRAPH_DEFAULT_ERROR_CODES` (the fixed codes the file throws, kept in step by a unit test), else `unrecognized-error`.

Evidence: on 2026-11-28 the Studio logged `graph-bootstrap-publication-unknown` 220 times in 35 minutes (two peers every ~18 s), filling the 100-entry buffer; the M5 logged `owned-custody-restore-unavailable` on 48 consecutive boots with no cause.

## Decision-point inventory

None added. The throttle decides only whether a warning is written; the sync decision (`unavailable`/`refused`, the thrown `graph-bootstrap-publication-unknown`) is unchanged.

## 1. Over-block

A second discovery failure of the same machine and class within 15 minutes is not written again. The first entry can still be pushed out of the warning list by other warnings during that window, and then this cause is not visible until the window ends; sync stays pending regardless; a machine that switches from not confirming to refusing gets its own entry. The condition is still visible (the first entry stays, and sync stays pending exactly as before).

## 2. Under-block

Not applicable.

## 3. Level-of-abstraction fit

Throttled at the one place this class reports, next to the reason it reports.

## 4. Signal vs authority compliance

Signal only; the warning gates nothing.

## 4b. Judgment-point check

No judgment point added.

## 5. Interactions

Fewer repeated entries reach the degradation buffer, its console line, the persisted log, `GET /health/degradations` and the feedback path (when connected). The machine id now appears in that impact text on all those surfaces: it is an installed peer's machine id, an internal identifier other degradations and pool reads already show; no secret. The boot cause copies only an exact known code, so no path, token or free text can appear.

## 6. External surfaces

The impact text goes wherever degradations go: the console line, the persisted log, `GET /health/degradations`, and, when the feedback path is connected, a degradation feedback description that may be forwarded upstream. So a peer's machine id (an opaque installation identifier, already present in pool reads and other degradations) can leave this installation in a feedback report. No secret, path or free text can. One more identifier: the reporter appends this machine's nickname or hostname to a reason whose text mentions storage, and one allowlisted boot code (`graph-stage-disk-quota-invalid`) contains "disk", so that boot warning can carry the local machine name into feedback too.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — this changes internal warning text and frequency only; no screen file is touched.

## 7. Multi-machine posture

Per-machine, in-memory; each machine throttles its own reports. Restart resets the window, so each boot still records the first occurrence.

## 8. Rollback cost

Revert the two source files; no stored state.

## Evidence pointers

- `tests/unit/conversation-graph-default-report-throttle.test.ts`: throttle timing, per-key separation, the 11-28 flood shape (2 entries in 15 minutes), key bound, discovery key classes, and the boot code allowlist (graph codes kept; paths, digits, other codes, error names and non-errors refused). Production wiring of discovery is not exercised by a unit test (the class needs a full fleet); the change there is one call site.
- `tsc --noEmit`: clean.

## Second-pass review

**Reviewer:** an independent read-only reviewer subagent with no author context, on the exact staged tree: CONCUR, nothing blocking. It read all of discoverPublication and confirmed every sync decision is byte-identical, that the round's failures are reported before any later throw, that the throttle is bounded and monotonic, and that restoreFailureCode cannot leak. Its minor points were applied (a misplaced comment, this section, the overview's wording on which errors are named). It notes discovery wiring is checked by reading, not by a unit test.

Before it, Codex CLI (a different model family) ran three rounds; fixed along the way: a shape-based code filter replaced by an exact allowlist, the throttle scoped to discovery only, a monotonic clock, one report per round (two same-millisecond reports overwrote each other on disk), and the disclosure of where the impact text travels.
