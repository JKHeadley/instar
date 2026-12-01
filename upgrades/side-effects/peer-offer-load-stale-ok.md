# Side-Effects Review — Peer offers: stale-but-admitting load fallback + accepted-offer round-trip bound (CMT-2082)

**Version / slug:** `peer-offer-load-stale-ok`
**Date:** `2026-11-29`
**Author:** `echo (Scaling the Test Line, topic 145097)`
**Second-pass reviewer:** `independent reviewer subagent (response appended)`

Tier 1 (small, reversible, no new authority). ELI16: `docs/specs/peer-offer-load-stale-ok.eli16.md`. Ask: Throughput ea0c86f9 (2026-11-29 08:28 PT), agreed f5b73745; commitment CMT-2082. Code map: `.instar/state/handoffs/cmt-2082-code-map-145097.md`.

## Summary of the change

Two files of logic, two test files:

1. `src/core/machineResourceProfile.ts` — `LOAD_REPORT_STALE_OK_MS = 120_000` and `staleAdmittingLoadPerCore(m, now)`: when `freshLoadPerCore` is null (the report is past the 60 s fresh bound and no fresh receipt backs a load-average fallback), the SAME report is read again under the two-minute bound. It decides on the report's OWN verdict (`ok` / `elevated`), because the pool registry rewrites the row's `loadVerdict` to `unknown` the moment a report is past the fresh bound (`MachinePoolRegistry`: `isLoadReportFresh(...) ? report.verdict : 'unknown'`) — the second-pass finding that the first draft read the row field and so could never fire in production. A row verdict of `saturated` / `impaired` still refuses. The same report's refusals ride with its number: `memoryPressured: true`, `admissionEnforced && acceptingWork === false`, or `heavyPending > 0` refuse — a stale reading is trusted in both directions or not at all. `heavyHeadroom` and `heavyFit` take a trailing options object `HeavyFitOptions { staleAdmitting?: boolean }` (default off). Only with `staleAdmitting: true` do they use `fresh ?? staleAdmitting`, and `heavyFit` then reports `reason: 'load-stale-ok'` when it admitted on the stale reading (new member of the `reason` union; `HeavyHeadroom` unchanged). The ONLY caller that passes it is the Local Verify peer-fit seam in `src/commands/server.ts`. Session placement (`PlacementExecutor`, `agentSessionPlacement.peerRoom`) and the `heavyWorkPlacement` preview keep the fresh-only rule byte for byte: load-unknown is never idle there. Unknown report verdicts, offline rows and readings older than two minutes stay `load-unknown`.
2. `src/localVerify/localVerifyWiring.ts` — `makePeerClient(authToken, agentId, fetchImpl, timeoutMs = 10_000, runTimeoutMs = PEER_RUN_TIMEOUT_MS)`: the `call()` helper takes a per-call bound; `status()` keeps 10 s; `run()` waits `PEER_RUN_TIMEOUT_MS = 45_000`. `LocalVerifyService`'s `peer-dispatch-unanswered` audit is unchanged and now fires only after the longer bound.

Files: `src/core/machineResourceProfile.ts`, `src/commands/server.ts` (the peer-fit seam passes the option), `src/localVerify/localVerifyWiring.ts`, `tests/unit/machine-resource-profile.test.ts` (+8 cases: both edges at exactly 60 s and 120 s, registry-shaped rows, the report's own verdict, the three refusals, offline, fresh-first), `tests/unit/local-verify-peer-client-timeouts.test.ts` (new, 4 cases), this artifact, the ELI16.

## Decision-point inventory

- `heavyHeadroom` / `heavyFit` — modify, behind an opt-in option — at the Local Verify peer seam ONLY, admits on a stale reading when that reading's own verdict admitted and it is at most two minutes old. Every other caller is unchanged. Deterministic; the floor (`HEAVY_WORK_FLOOR.maxLoadPerCore`) and the saturated/impaired rule are untouched.
- Peer client `run()` bound — modify — 10 s → 45 s for the hand-over request only.

## 1. Over-block

- A machine whose load rose sharply inside the last two minutes after an admitting reading can be admitted one more heavy item than a fresh reading would allow. Bounded: the reading must have admitted, the window is two minutes, and the floor still applies to the stale number plus pending items. The pre-change behaviour (skip) remains for every other case.
- `status()` still answers null for a slow status read (unchanged); a slow peer still looks absent for status.

## 2. Under-block

- A verifier that accepts an offer in 44 s is now admitted where it was recorded unanswered; a verifier that answers in 46 s is still unanswered and the coordinator's recovery ladder treats the attempt as before. The bound is a constant, not a config key (no new surface; a later tuning is a one-line change with its test).
- Session placement (heavy, standard and light) and the placement preview do NOT widen: they call `heavyFit`/`heavyHeadroom` without the option and still treat a machine with no fresh reading as `load-unknown`. Only verifier offers widen.
- A silent peer now holds the single-flight dispatch loop for up to 45 s per attempt instead of 10 s (the loop awaits one peer at a time), so the next peer's offer can be delayed by up to 45 s behind a dead peer. Bounded; the coordinator's recovery ladder is unchanged.

## 3. Level-of-abstraction fit

- The fallback lives beside `freshLoadPerCore` in the one module that defines freshness, but it is opt-in per caller (`HeavyFitOptions.staleAdmitting`). Only the Local Verify peer-fit seam opts in, because only verifier offers lose work to a late heartbeat that the next reading fixes. Session placement keeps "load-unknown is never idle".
- The timeout split is inside the one client factory; call sites are unchanged.

## 4. Signal vs authority compliance

- No new blocking authority: the change admits in one more bounded case at one seam and otherwise behaves as before. `heavyFit` returns the reason `load-stale-ok` to the seam; `fitPeers` audits only skipped peers (`peer-skipped-resource`), so an admitted peer's reason is not written anywhere today. That is unchanged behaviour, stated here so no reader expects a record.

## 4b. Judgment-point check

- Both points are deterministic by design (a time bound and a verdict test); no judgment candidate.

## 5. Interactions

- `effectivePending` and `peerMemoryReason` still require a FRESH report (unchanged); the stale path therefore refuses on its own when the same report carries `heavyPending > 0`, `memoryPressured: true` or an enforced `acceptingWork: false`, so a stale reading can never be read as "room" while its own warnings are dropped (second-pass finding, folded with a test per claim).
- `agentSessionPlacement`, `PlacementExecutor` and `heavyWorkPlacement.previewPlacement` pass no option and are byte-identical to main (their files are not in this diff); `tests/unit/placement-resource-aware.test.ts` "load-unknown is never idle" stays green as the guard.

## 6. External surfaces

- None visible: `GET /placement/preview` is unchanged. No route, config, template or migration change. The audit event names are unchanged. The `MachineFit.reason` type gains `load-stale-ok`, returned only at the opted-in seam.

## 6b. Operator-surface quality

- No operator surface changes. No new screen.

## 6c. Delight the user

- Screenshots: no visible change; no screen's layout or wording changes. The person sees fewer skipped verify offers and fewer false "unanswered" rows in Throughput's journal.

## 7. Multi-machine posture (Cross-Machine Coherence)

- Proxied-on-read, unchanged: the readings are the pool registry rows every machine already receives; the fallback is a pure function of a row. No new per-machine state.

## 8. Rollback cost

- Revert the PR; behaviour returns to the 60 s bound and the 10 s client bound. No data, config or migration.

## Class-Closure Declaration

Every caller of `heavyFit` / `heavyHeadroom` was enumerated — `PlacementExecutor.ts:325`, `agentSessionPlacement.ts:113-117`, `heavyWorkPlacement.ts:76-83`, and the Local Verify peer-fit seam `src/commands/server.ts:27942` (the offer path this change exists for; `fitPeers` keys on `eligible`, sorts on `loadPerCore`, audits `reason` for skipped peers only). Only the seam passes `{ staleAdmitting: true }`; the other three pass no option and keep the fresh-only rule. `makePeerClient` has one production caller (`localVerifyWiring.ts` wiring) and the test fakes; the trailing optional parameter keeps every existing call. No new self-triggered action: the dispatch loop is the registered controller `local-verify-peer-dispatch`, and a longer timeout on one request is not a new loop.

## Second-pass review

**Reviewer:** independent reviewer subagent, no author context, exact working tree, two rounds on 2026-11-29.

**Round 1 (13:05 PT): Concern raised** — two BLOCKING: (B1) the stale fallback read the row's `loadVerdict`, which the pool registry rewrites to `unknown` once a report is past 60 s, so it could never fire in production, and the tests passed only on a row shape the registry never builds; (B2) once live, it would have trusted the stale number while dropping the same report's refusals (memory short, refusing work, heavy pending), which `effectivePending` / `peerMemoryReason` / `isRefusingWork` only read when fresh. Seven minors: standard/light placement widened without saying so; the peer-fit seam missing from the caller list; two orphaned doc comments; unpinned 60 s / 120 s edges; an odd offline expression; the saturated/impaired cases proving nothing about the new line; the 45 s single-flight dispatch delay unstated. **All folded:** the report's own verdict decides (row saturated/impaired still refuses); the three refusals refuse; `peerRoom` and the preview say `load-stale-ok`; comments re-attached; registry-shaped test rows with both edges and a test per refusal; artifact and ELI16 corrected.

**Round 2 (13:16 PT, folded tree): Concur with the review — no blocking issue remains.** Verified: no stale row can admit while its report says memory-short, refusing (enforced) or pending; the only entry to the stale reading is `staleAdmittingLoadPerCore`, which covers `heavyFit`, `heavyHeadroom`, both `peerRoom` branches and the preview; the test helper matches the registry row shape on the fields that matter (one harmless mismatch at exactly 60 s); each guard has a test that fails without it. Recorded, not changed: a row with a fresh contact and a load average but a stale report admits on the load average through the pre-existing fresh path without reading the stale report's warnings (predates this change; not widened by it). Its last minor (the §5 light-work bullet) is corrected above.


## Scope correction after the first verify (14:20 PT 29 Nov)

Local Verify on the M5 (ea604f67) failed `tests/unit/placement-resource-aware.test.ts` "heavy work a big machine with no fresh load is not eligible (load-unknown is never idle)": the rule had reached session placement through `heavyFit`. Round 1's minor asked the change to say so for standard/light placement; the right answer is that session placement must not change at all. The rule is now an opt-in option on `heavyHeadroom`/`heavyFit` that only the Local Verify peer-fit seam passes; the `agentSessionPlacement` and `heavyWorkPlacement` edits are reverted to main. The sections above are rewritten to match (rounds 1 and 2 are kept as the record of what was reviewed then). Tests: a new case pins that without the option an 89 s stale-but-admitting row stays `load-unknown`; the stale cases pass the option.

**Round 3 (14:22 PT, scoped tree): Concern raised** — scoping correct (only the seam opts in; the other three callers byte-identical to main; no other path), but the ELI16, the fragment and this paragraph claimed the offer audit records `load-stale-ok`, which it does not (`fitPeers` audits skips only), and older sections still described the widening. **Folded:** the claim removed from all three (§4 now states that an admitted peer's reason is not recorded), sections 2, 3, 5, 6, 6b, 6c and the Class-Closure Declaration rewritten.

**Round 4 (14:23 PT, folded tree): Concur with the review.** The artifact, ELI16 and fragment match the scoped code; one wording nit in the fragment (its last line now reads "Verify offers to peers admit") was folded.

Reviewer: independent reviewer subagent; final verdict Concur (round 4).
