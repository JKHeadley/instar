# Side-Effects Review — Peer offers: stale-but-admitting load fallback + accepted-offer round-trip bound (CMT-2082)

**Version / slug:** `peer-offer-load-stale-ok`
**Date:** `2026-11-29`
**Author:** `echo (Scaling the Test Line, topic 145097)`
**Second-pass reviewer:** `independent reviewer subagent (response appended)`

Tier 1 (small, reversible, no new authority). ELI16: `docs/specs/peer-offer-load-stale-ok.eli16.md`. Ask: Throughput ea0c86f9 (2026-11-29 08:28 PT), agreed f5b73745; commitment CMT-2082. Code map: `.instar/state/handoffs/cmt-2082-code-map-145097.md`.

## Summary of the change

Two files of logic, two test files:

1. `src/core/machineResourceProfile.ts` — `LOAD_REPORT_STALE_OK_MS = 120_000` and `staleAdmittingLoadPerCore(m, now)`: when `freshLoadPerCore` is null (the report is past the 60 s fresh bound and no fresh receipt backs a load-average fallback), the SAME report is read again under the two-minute bound. It decides on the report's OWN verdict (`ok` / `elevated`), because the pool registry rewrites the row's `loadVerdict` to `unknown` the moment a report is past the fresh bound (`MachinePoolRegistry`: `isLoadReportFresh(...) ? report.verdict : 'unknown'`) — the second-pass finding that the first draft read the row field and so could never fire in production. A row verdict of `saturated` / `impaired` still refuses. The same report's refusals ride with its number: `memoryPressured: true`, `admissionEnforced && acceptingWork === false`, or `heavyPending > 0` refuse — a stale reading is trusted in both directions or not at all. `heavyHeadroom` uses `fresh ?? staleAdmitting`; `heavyFit` reports `reason: 'load-stale-ok'` when it admitted on the stale reading (new member of the `reason` union; `HeavyHeadroom` unchanged); `agentSessionPlacement`'s standard/light `peerRoom` and the `heavyWorkPlacement` preview row say `load-stale-ok` the same way. Unknown report verdicts, offline rows and readings older than two minutes stay `load-unknown`.
2. `src/localVerify/localVerifyWiring.ts` — `makePeerClient(authToken, agentId, fetchImpl, timeoutMs = 10_000, runTimeoutMs = PEER_RUN_TIMEOUT_MS)`: the `call()` helper takes a per-call bound; `status()` keeps 10 s; `run()` waits `PEER_RUN_TIMEOUT_MS = 45_000`. `LocalVerifyService`'s `peer-dispatch-unanswered` audit is unchanged and now fires only after the longer bound.

Files: `src/core/machineResourceProfile.ts`, `src/core/agentSessionPlacement.ts`, `src/core/heavyWorkPlacement.ts`, `src/localVerify/localVerifyWiring.ts`, `tests/unit/machine-resource-profile.test.ts` (+8 cases: both edges at exactly 60 s and 120 s, registry-shaped rows, the report's own verdict, the three refusals, offline, fresh-first), `tests/unit/local-verify-peer-client-timeouts.test.ts` (new, 4 cases), this artifact, the ELI16.

## Decision-point inventory

- `heavyHeadroom` / `heavyFit` (placement admission of a heavy item, including a verifier offer) — modify — admits on a stale reading ONLY when that reading's own verdict admitted and it is at most two minutes old. Deterministic; the floor (`HEAVY_WORK_FLOOR.maxLoadPerCore`) and the saturated/impaired rule are untouched.
- Peer client `run()` bound — modify — 10 s → 45 s for the hand-over request only.

## 1. Over-block

- A machine whose load rose sharply inside the last two minutes after an admitting reading can be admitted one more heavy item than a fresh reading would allow. Bounded: the reading must have admitted, the window is two minutes, and the floor still applies to the stale number plus pending items. The pre-change behaviour (skip) remains for every other case.
- `status()` still answers null for a slow status read (unchanged); a slow peer still looks absent for status.

## 2. Under-block

- A verifier that accepts an offer in 44 s is now admitted where it was recorded unanswered; a verifier that answers in 46 s is still unanswered and the coordinator's recovery ladder treats the attempt as before. The bound is a constant, not a config key (no new surface; a later tuning is a one-line change with its test).
- `placementLoad` (the per-core score used for light/standard placement ordering) still uses the fresh reading only. Admission (not ordering) widens for every weight that reads `heavyHeadroom`: heavy items through `heavyFit`, and standard/light agent-session placement through `peerRoom`, which now also reports `load-stale-ok`; the placement preview row agrees.
- A silent peer now holds the single-flight dispatch loop for up to 45 s per attempt instead of 10 s (the loop awaits one peer at a time), so the next peer's offer can be delayed by up to 45 s behind a dead peer. Bounded; the coordinator's recovery ladder is unchanged.

## 3. Level-of-abstraction fit

- The fallback lives beside `freshLoadPerCore` in the one module that defines freshness, so every caller of `heavyFit`/`heavyHeadroom` (PlacementExecutor, agentSessionPlacement, heavyWorkPlacement preview) gets the same rule and the same `load-stale-ok` reason; no caller-side special case.
- The timeout split is inside the one client factory; call sites are unchanged.

## 4. Signal vs authority compliance

- No new blocking authority: the change admits in one more bounded case and otherwise behaves as before. The reason `load-stale-ok` is a signal on the preview row and in `heavyFit` for audit.

## 4b. Judgment-point check

- Both points are deterministic by design (a time bound and a verdict test); no judgment candidate.

## 5. Interactions

- `effectivePending` and `peerMemoryReason` still require a FRESH report (unchanged); the stale path therefore refuses on its own when the same report carries `heavyPending > 0`, `memoryPressured: true` or an enforced `acceptingWork: false`, so a stale reading can never be read as "room" while its own warnings are dropped (second-pass finding, folded with a test per claim).
- `agentSessionPlacement` reads `heavyHeadroom` directly, so an agent-session placement on a stale-but-admitting machine is admitted consistently with a verifier offer.
- `heavyWorkPlacement.previewPlacement` rows show `why: 'load-stale-ok'` for heavy work and for light work alike when the stale reading admits; `load-unknown` only when it does not.

## 6. External surfaces

- `GET /placement/preview` rows: a new `why` value `load-stale-ok`. No route, config, template or migration change. The audit event names are unchanged.

## 6b. Operator-surface quality

- `load-stale-ok` is a token on an operator preview table beside `fits` / `load-unknown` / `machine-busy`; same vocabulary style. No new screen.

## 6c. Delight the user

- Screenshots: no visible change — the placement preview gains one more reason token in an existing column; no screen's layout or wording changes. The person sees fewer skipped offers and fewer false "unanswered" rows in Throughput's journal.

## 7. Multi-machine posture (Cross-Machine Coherence)

- Proxied-on-read, unchanged: the readings are the pool registry rows every machine already receives; the fallback is a pure function of a row. No new per-machine state.

## 8. Rollback cost

- Revert the PR; behaviour returns to the 60 s bound and the 10 s client bound. No data, config or migration.

## Class-Closure Declaration

Every caller of `heavyFit` / `heavyHeadroom` was enumerated — `PlacementExecutor.ts:325`, `agentSessionPlacement.ts:113-117`, `heavyWorkPlacement.ts:76-83`, and the Local Verify peer-fit seam `src/commands/server.ts:27941` (the offer path this change exists for; `fitPeers` keys on `eligible`, sorts on `loadPerCore`, audits `reason`) — and all ride the same rule. `makePeerClient` has one production caller (`localVerifyWiring.ts` wiring) and the test fakes; the trailing optional parameter keeps every existing call. No new self-triggered action: the dispatch loop is the registered controller `local-verify-peer-dispatch`, and a longer timeout on one request is not a new loop.

## Second-pass review

**Reviewer:** independent reviewer subagent, no author context, exact working tree, two rounds on 2026-11-29.

**Round 1 (13:05 PT): Concern raised** — two BLOCKING: (B1) the stale fallback read the row's `loadVerdict`, which the pool registry rewrites to `unknown` once a report is past 60 s, so it could never fire in production, and the tests passed only on a row shape the registry never builds; (B2) once live, it would have trusted the stale number while dropping the same report's refusals (memory short, refusing work, heavy pending), which `effectivePending` / `peerMemoryReason` / `isRefusingWork` only read when fresh. Seven minors: standard/light placement widened without saying so; the peer-fit seam missing from the caller list; two orphaned doc comments; unpinned 60 s / 120 s edges; an odd offline expression; the saturated/impaired cases proving nothing about the new line; the 45 s single-flight dispatch delay unstated. **All folded:** the report's own verdict decides (row saturated/impaired still refuses); the three refusals refuse; `peerRoom` and the preview say `load-stale-ok`; comments re-attached; registry-shaped test rows with both edges and a test per refusal; artifact and ELI16 corrected.

**Round 2 (13:16 PT, folded tree): Concur with the review — no blocking issue remains.** Verified: no stale row can admit while its report says memory-short, refusing (enforced) or pending; the only entry to the stale reading is `staleAdmittingLoadPerCore`, which covers `heavyFit`, `heavyHeadroom`, both `peerRoom` branches and the preview; the test helper matches the registry row shape on the fields that matter (one harmless mismatch at exactly 60 s); each guard has a test that fails without it. Recorded, not changed: a row with a fresh contact and a load average but a stale report admits on the load average through the pre-existing fresh path without reading the stale report's warnings (predates this change; not widened by it). Its last minor (the §5 light-work bullet) is corrected above.
