# Side-Effects Review — Local Verify's dispatcher honours a binding planned gap

**Version / slug:** `planned-gap-dispatch`
**Date:** `2026-12-12`
**Author:** `echo`
**Second-pass reviewer:** Increasing Throughput (a peer session, not the author's subagent): CONCUR, 12 Dec 05:39 PT
**Change class:** capability — ladder: not applicable: inert until `monitoring.localVerify.plannedGaps.bookerSession` is set (no gap binds without it, so admission is unchanged), then Local Verify's dispatcher holds back what a binding gap covers, and a revert removes it with nothing to clean up

## Summary of the change

Harm prevented: a booked install window on a test machine is taken by an automatic `main` check or a PR run the second a slot frees, because the planned-gap record shipped in #4322 (6 Dec) is read by nothing. Admission starts the next run in about a second, so a booking written as "at the next idle moment" never lands.

`src/localVerify/LocalVerifyService.ts`: one optional seam, `plannedGapAdmission(q)`. The dispatcher asks it (a) in `nextRunnableQueuedEntry`, the one choice every local start passes through (the pump, `refreshMainThenStart`'s re-check and the pump after `refreshBaseThenPump`), with `machine` = this machine's id from the shared accessor below; (b) when choosing a peer's candidate in `dispatchOnce` (a held entry is passed over, so the next eligible one, for example a ladder car during a drain, can still go to that peer; a peer whose every candidate is held ends only its own turn), and again at the moment of reserving, with `machine` = the peer's id; and (c) in `startArbitration` before the full `main-arbitration` run is sent (`machine` = that peer, `isMain`), so a gap that holds main keeps that peer from arbitrating; the next candidate is tried and with none the owner is told once, exactly as before. A held entry keeps its place. Each hold writes one `planned-gap-deferred` audit row per gap, PR and head (row `{ ts, event, gapId, pr, head }` plus `machine`, `phase`, `endAt`; read back by the route's `heldBack`), deduplicated in memory, and arms one timer at the gap's end that pumps the queue, so the held run starts when the gap ends with no other event. Only admission is asked: a running check is never cancelled. `isMain` is set for a `main` verify (held only by a `holdsMain` gap). No run-length estimate is passed, so the store's 60-minute default applies in the drain. A PR at the merge-throughput label level (the highest PR level on this base; there is no separate ladder level) is asked with `windowOnly: true`: the drain never holds a ladder car, only the window does. A seam that throws, or a record that cannot be read, admits and is audited once per distinct error (`planned-gap-check-error`).

`src/localVerify/PlannedGapStore.ts`: `AdmissionQuery.windowOnly`; `PLANNED_GAP_LIMITS.maxWindowMs` from 24 hours to 30 minutes (refused at booking with the limit named, and a longer row never binds); new `PLANNED_GAP_LIMITS.minGapBetweenOwnBookingsMs` = 10 minutes: a booker's gap may not start within 10 minutes of the end of the same booker's previous gap on the same machine (refused at booking in both booking orders; a hand-written row breaking it does not bind) unless the later gap carries the Chief's basis message, checked by the same `chiefBasisRefusal` that `holdsMain` uses (factored out, unchanged behaviour). `parsePlannedGapPolicy` is shared by the wiring and the booking script.

`src/localVerify/localVerifyMachineId.ts`: one accessor for this machine's gap id (the machine identity's id, else `m_host_<hostname>`, the service's own fallback), read live. The dispatcher's own-machine check (seam `plannedGapSelfMachineId`), the planned-gaps route's `machineId` (`src/server/routes.ts`, which before reported the identity id or null) and the booking script's default `--machine` all use it, so on a standalone or newly paired host a booking names the id the dispatcher asks about.

`src/localVerify/localVerifyWiring.ts` builds one `PlannedGapStore` for the service (same state dir and message-store approval resolver as the read route) and passes `isAdmissionBlocked` as the seam; the approving sessions are read live from `monitoring.localVerify.plannedGaps` through the new optional `plannedGapsConfig` option, which `src/commands/server.ts` supplies from `liveConfig`, so setting the config needs no restart. `scripts/local-verify-book-gap.mjs` books, releases and lists through the built store (one command each) and prints the exact booking message. Awareness entry updated.

## Decision-point inventory

- Added: admission (local start and peer reservation) asks the binding gaps. The decision itself is the store's existing pure `decideAdmission`, plus `windowOnly`.
- Changed: booking refuses a window over 30 minutes (was 24 hours) and a too-soon own booking; validation does not bind either.
- Unchanged: a running check, the queue order, fair share between `main` and PRs, the main-red hold, operator holds and fronts, and every peer fit rule.

## 1. Over-block

A held PR waits up to the gap's length plus its drain (at most 30 minutes plus the booked drain, 60 minutes by default). That is the booking's purpose. Bounds: a window is at most 30 minutes; one booker cannot chain windows within 10 minutes of each other without the Chief's basis; a ladder car is never held by the drain. A gap binds only with a delivered `BOOK <id>` message from the configured booking session, so a hand-written row holds nothing. With no booking session configured (today), nothing binds and admission is byte-for-byte unchanged.

## 2. Under-block

A run admitted on the 60-minute default before the drain that then overruns still crosses into the window (a running check is never cancelled, by design); the graduation criterion in the spec counts that as a miss. A gap released early frees the queue at the next pump, not at the release moment (the wake is armed at the booked end); any request, finish or tick pumps. A gap on a peer is honoured only by the coordinator that reads this record (the spec's posture: book on the coordinator).

## 3. Level-of-abstraction fit

The check sits at the two points every run passes before it can start: the local choice and the peer reservation. It adds no scheduling of its own.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

The authority is the approved booking (the configured booking session's delivered message, and the Chief's basis message for `holdsMain` and the spacing exception), checked by the store. The dispatcher only obeys a binding decision; a broken record admits.

## 4b. Judgment-point check

No new judgment point. The two limits are fixed numbers set by the Chief (30 minutes, 10 minutes), named in `PLANNED_GAP_LIMITS`.

## 5. Interactions

The deferred rows go to the existing Local Verify audit log, which rotates; the route reads its tail. The wake timer is one at a time (the earliest pending gap end); the pump it calls is the existing one, which re-arms if another gap still holds. The seam is called on each selection (a small file read and message lookups); `nextRunnableQueuedEntry` also runs for suite-priority bookkeeping, which is why the row is deduplicated. The spec's 24-hour window row (docs/specs/planned-gap-record.md, "Longest window 24 hours") is superseded by the Chief's 30-minute limit; the spec text is left as converged. Existing store tests that booked longer windows (daily alarm, binding-only count, the window-limit test, the route's midnight test, the e2e lifecycle) were resized to fit 30 minutes and the spacing rule.

## 6. External surfaces

A new script; one new audit event already named by the store (`planned-gap-deferred`) and one new audit event (`planned-gap-check-error`). No route, no config default written.

## 7. Multi-machine posture

The record is machine-local on the coordinator; the coordinator asks it for its own machine and for each peer it reserves for. A peer-only service never starts its own queued work, so it never asks. Machine ids are the ones the service already uses (`coordinator.identity.machineId` for itself, the configured peer `machineId` for peers); a gap must name the machine by that id.

## 8. Rollback cost

Revert the commit. No state migration; the record and its rows stay readable by the route.

## Conclusion

A binding gap now holds the line: nothing new starts on the gapped machine (or is handed to a gapped peer) during the window, only short runs start in the drain, ladder cars are held by the window only, the held run starts when the gap ends, and a gap is at most 30 minutes with 10 minutes between one booker's gaps.

## Screened

Screened GREEN on the Mac mini, run-718 (12 Dec 05:28 PT) on code tree f05fa1e6205fd579082e0474679dadaa4195ae8c: unit 18788 tests / 0 failed, integration 280 / 0, e2e 644 / 0, tsc 0, lint 0. That covers plannedGapDispatch.test.ts, peerVerifier.test.ts (the arbitration test), PlannedGapStore.test.ts, the planned-gaps route integration test, the planned-gaps e2e test, the other LocalVerifyService unit files and the awareness registry test.

## Not run

Nothing: the full suite ran in run-718. The live proof on the Mini is in the Landing checklist below.

## Landing checklist

1. Studio config write, by the machine stewardship session: `monitoring.localVerify.plannedGaps` = `{ bookerSession, chiefSession }` (the session names of the line operator and the Chief). Read live; no restart.
2. Live proof on the Mini first: print the booking text with `node scripts/local-verify-book-gap.mjs approval-text --id PG-proof --machine <mini id> --start <ISO a few minutes ahead> --duration 5 --drain-from <same ISO>`, send it from the booking session, then book with one command (`... book --id PG-proof --machine <mini id> --start <ISO> --duration 5 --drain-from <ISO> --drain-basis "live proof: no drain" --duration-source "declared: live proof" --purpose "Live proof" --approval <message id>`), and show: one `planned-gap-deferred` row on `GET /local-verify/planned-gaps` (`heldBack`), and the held run's start row in the audit log after the gap's end. Release early with one command if needed (`... release --id PG-proof`).

## Self-action

unbounded-self-action: n/a. The only timer added is a one-shot pump at a gap's end (earliest pending end only; gaps are at most 30 minutes and 500 rows); the pump is the existing queue pump. No restart, spawn, kill, retry or notify is added.

## Seen before

Searched: planned gap dispatcher, isAdmissionBlocked callers, planned-gap-deferred writers (git grep on origin/main 6c03b98f). Found: #4322 (the record, 6 Dec) states the dispatcher part is a separate change; no caller of `isAdmissionBlocked` and no writer of the deferred row on main. Differs: this is that dispatcher part.

## Second-pass review

**Reviewer:** Increasing Throughput (a peer session, not the author's subagent), CONCUR, 12 Dec 05:39 PT, harm-only: a static review of the delta from tree f3ffbc16 (its earlier HOLD) to code tree f05fa1e6205fd579082e0474679dadaa4195ae8c. Test evidence: Mac mini run-718 GREEN on that tree (see Screened). No named real harm.

Production source in this change: 241 lines added and 24 removed across six TypeScript files under src/ (LocalVerifyService.ts +104/−3, PlannedGapStore.ts +94/−18, localVerifyMachineId.ts +22 new, localVerifyWiring.ts +16, routes.ts +3/−2, server.ts +2), plus the booking script (scripts/local-verify-book-gap.mjs, 87 lines, new) and one rewritten awareness line. Throughput's first static pass (HOLD on tree f3ffbc16) found three gaps, all fixed here: the arbitration send bypassed the gap check; a held candidate skipped the whole peer instead of the next eligible entry; and this machine's gap id could differ between the dispatcher and the route/booking script.

## Follow-up with the rung-6 label car

The drain exemption keys on the merge-throughput label level today, because the ladder level (`QUEUE_PRIORITY.ladder`, 20) arrives with the rung-6 label car. Whichever of the two cars lands second changes that one line to the ladder level, so a ladder car is never held by a drain.
