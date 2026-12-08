# Side-Effects Review — Planned gaps: record, expiry and visibility for Local Verify

**Version / slug:** `planned-gap-record`
**Date:** `2026-12-05`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (fresh context)`
**Change class:** `Change class: capability — ladder: not applicable: inert until a booking session is configured (no gap binds without it), changes no admission behaviour until the separate dispatcher change calls it, and a revert removes it with nothing to clean up`

## Summary of the change

Adds a machine-local record of planned gaps for Local Verify: booked windows on one test machine during which no new verify run should start. `src/localVerify/PlannedGapStore.ts` holds the store (book, release, prune, list, snapshot, `isAdmissionBlocked`), the pure `decideAdmission`, the approval checks against the agent's own message store, the daily-minutes figure with its four-hour alarm, and the held-back audit reader. `src/localVerify/plannedGapRoutes.ts` adds the read-only `GET /local-verify/planned-gaps`, registered in `src/server/routes.ts`. `src/localVerify/localVerifyWiring.ts` gains only the optional `plannedGaps` config type. `src/data/state-coherence-registry.json` registers the record and its log; `src/data/awareness/local-verify-planned-gaps.md` tells agents the route exists. The dispatcher calling `isAdmissionBlocked` is a separate change with its owner, so this change alters no admission decision on its own. Spec: `docs/specs/planned-gap-record.md` (converged, approved).

## Decision-point inventory

- `decideAdmission` / `PlannedGapStore.isAdmissionBlocked` — add — answers "may a verify run start on this machine now?" (window, drain before it, `main` only with a Chief basis). Not yet called by the dispatcher.
- Approval check (`validateGap`, `bodyNamesGap`) — add — whether a stored row binds: delivered message from the configured booking session, first line `BOOK <id>`, exact id, machine, window and drain start, window size unchanged; `HOLD-MAIN <id>` from a different, configured Chief session for `holdsMain`.
- Booking refusals (`book`) — add — size mismatch, window over 24 hours, text over its cap, overlap on the same machine, duplicate id, held lock, record changed since read.
- Read-time ignore rules (`classify`) — add — duplicate ids and overlapping open windows on one machine are both ignored, with a reason.
- Daily alarm — add — signal only above 240 minutes per machine per UTC day; never refuses.

---

## 1. Over-block

The store itself blocks nothing in the queue today; `decideAdmission` gains block power only when the dispatcher calls it. Within the booking path:

- A legitimate job longer than 24 hours cannot be booked as one window (`window-too-long`); it must be split into consecutive windows.
- A purpose over 300 characters or a label over 200 is refused at booking; the caller shortens it.
- A run with no estimate, starting during the drain, is assumed to take 60 minutes and is held even if it would have finished in two. This is the safe direction for the booked job; the dispatcher passes a real estimate when it has one.
- A concurrent second helper call while the lock is held is refused (`record-busy`) and must retry.
- A legitimate booking whose approval message was written in a different format (action not on the first line, times missing) does not bind; it is shown as ignored with its reason, so the scheduling session sees why.

---

## 2. Under-block

- Times are not compared by role: two times swapped with each other in a hand edit would still pass the text check (the window-size and overlap checks catch most such edits). Accepted at the convergence cap; listed as later work.
- Clearing `releasedAt` by hand, or restoring an older copy of the record, revives a released booking unless a later booking overlaps it. Stated plainly in the spec.
- Two calls clearing the same stale lock at the same instant, or a call stalled over 5 minutes inside its own write, could still lose an update; the changed-file check refuses most such cases, and every write is logged.
- A first line `BOOK <id>` followed by a condition on a later line still counts: the booking helper writes a fixed format, and this is a guard on structured input, not a reading of meaning.
- Anyone with the agent's auth token could write a message into the store that looks delivered from the booking session; the trust boundary is the agent's own message store, as stated in the spec.

---

## 3. Level-of-abstraction fit

The store is a deterministic record with a pure decision function, sitting beside Local Verify's existing queue state rather than inside the dispatcher. That keeps the dispatcher as the one authority that admits runs: it will consult `decideAdmission` as one more input, the same way it already consults peer drain and per-PR holds. The approval check reuses the agent's existing message store (`messageStoreApprovalResolver`) rather than inventing a new approval channel, and writes go through `SafeFsExecutor` for removals and the repo's atomic-write pattern. No higher-level gate is duplicated: the route is read-only and the operator decision lives in the booking session's message, not in this code.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [ ] No — this change produces a signal consumed by an existing smart gate.
- [x] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context (LLM-backed with recent history or equivalent).
- [ ] ⚠️ Yes, with brittle logic — STOP.

Today nothing calls `decideAdmission` from the dispatcher, so no queued run is blocked by this change (the other `decideAdmission` in `src/core/trustJourney/` is an unrelated function with the same name). Booking refusals and the bind checks do refuse inputs, but they are guards on structured, operator-approved input written by the booking helper, not judgments about meaning; the dispatcher block arrives with the separate change. When the dispatcher change wires it, the blocking authority it exercises comes from an explicit, delivered approval message from a configured session (structured data, not an inference), bounded by a stated window that ends by itself; the deterministic checks are guards on that structured input, which is the pattern the reference allows for safety guards on scheduled, approved actions. The daily alarm is a signal only.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The fixed limits (24-hour cap, text caps, 60-minute default drain and run estimate, 5-minute stale lock, 7-day prune, 240-minute alarm, 512 KB audit tail, 200 held-back rows) are each classified in the spec's `## Decision points touched` table as a judgment-candidate with a floor and an arbiter (the twice-weekly cost review), and live in `PLANNED_GAP_LIMITS`. The approval, overlap and lock rules are declared invariants (irreversible-consequence or enumerable-domain) with evidence in the same table.

---

## 5. Interactions

- **Shadowing:** none today. Once wired, the gap check runs beside peer drain and per-PR holds in the dispatcher; a gap only ever holds a run, never forces one, so it cannot shadow an existing hold.
- **Double-fire:** the route and `isAdmissionBlocked` read the same record through one `snapshot`, so the view and the decision agree. Nothing here sends notices.
- **Races:** writes are serialized by an exclusive lock file plus a changed-file check; reads tolerate a concurrent write because writes are atomic renames. The held-back audit log is written by the dispatcher change (event `planned-gap-deferred`), read here by tail with truncation reported.
- **Feedback loops:** none. The record does not read verify results, and the daily alarm is not fed back into booking.

---

## 6. External surfaces

- Other agents on the same machine: none; state lives under this agent's own state directory.
- Install base: a new read-only authenticated route and an optional config block; absent config means nothing binds.
- External systems: none (no Telegram, Slack or GitHub calls).
- Persistent state: `state/local-verify/planned-gaps.json`, a transient `.lock` beside it, and `planned-gaps.log.jsonl` rotating at 1 MB, 3 files. Registered in the state-coherence registry; rows pruned 7 days after their end.
- Timing: decisions use the caller's clock; stale-lock age uses wall clock.
- **Operator surface:** no operator-facing actions. The operator's decision is expressed through the scheduling session's message; the route is a read-only view the agent relays in plain words.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

---

## 6c. Delight the user (Delight the User standard)

No screen a person sees is touched.

- Screenshots: no visible change — the change adds a store, a read-only JSON route and an awareness entry; no dashboard, app or site file is touched.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**machine-local BY DESIGN**, under the operator-ratified lease-holder-local posture of Local Verify's queue and admission state (cited in the spec's Multi-machine posture section). The record lives where the scheduling session writes it, its approvals are checked against that machine's message store, and it binds only where the Local Verify coordinator that reads it runs, so the scheduling session books on the lease holder. Rows name their target machine, so one file can describe gaps on peers.

- User-facing notices: none emitted.
- Durable state: the record does not move on a lease transfer; a new holder starts with no gaps (fails open: runs are admitted). Stated in the spec as a limit.
- URLs: none generated.

**Status surfaces:** `GET /local-verify/planned-gaps` is new and answers for this machine's record only (`machineId` in the response names it). No `/status`, `/health`, `/capabilities` or `/channels` answer changes.

---

## 8. Rollback cost

- **Hot-fix release:** revert the change and ship a patch. Nothing else depends on the store until the dispatcher change lands.
- **Data migration:** none required. A leftover `planned-gaps.json` and its log are inert without the code and can be left or deleted.
- **Agent state repair:** none.
- **User visibility:** none; no admission behaviour changes with or without it.

---

## Conclusion

The review confirms the change is inert until both a booking session is configured and the separate dispatcher change calls it, and that every failure mode it has is visible (rows ignored with reasons, `recordError`, `heldBackError`, `heldBackTruncated`) and fails open. Spec convergence reshaped it substantially: stricter approval (first-line action, drain start, whole tokens, named times must belong to the row, unchanged window size), two-session rule for holding `main`, serialized writes with a lock file plus changed-file check, and narrowed claims. Accepted risks are listed in Under-block and in the convergence report. Tests were written but not run on this machine (shared verification machine; heavy runs need a booking), so the commit machine must run the three test files and the type checker before merge. Clear to ship once those pass.

---

## Second-pass review (if required)

**Reviewer:** independent reviewer subagent (fresh context)
**Independent read of the artifact: concur**

The artifact matches the code (limits, atomic write with lock file, read-only route, registry entries, machine-local posture, change class); the reviewer's two wording concerns (the response field is `machineId`, and the signal-vs-authority box needed a qualifier for booking refusals and a note on the same-named function) were fixed in this artifact before the trace was written.

---

## Evidence pointers

- Spec: `docs/specs/planned-gap-record.md`; convergence report: `docs/specs/reports/planned-gap-record-convergence.md`; plain-words overview: `docs/specs/planned-gap-record.eli16.md`.
- Tests: `tests/unit/localVerify/PlannedGapStore.test.ts`, `tests/integration/local-verify-planned-gaps-route.test.ts`, `tests/e2e/local-verify-planned-gaps-alive.test.ts` (not run here; see Conclusion).
- Repo lints run clean on this tree: no-wholefile-sync-read, state-registry, no-direct-destructive, store-retention-declared, awareness-entry-registry, and the other source lints (self-action, sync-subprocess, duplicate definitions, and others).

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. The change adds no self-triggered controller (no loop, monitor, reaper or retry that acts on its own).
