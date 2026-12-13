# CONST6 report: constitution check round 6 (conf-11 and conf-12, 13 findings each)

Scope: PR #4364 (PR description route), worktree only. Per the task rules, nothing was compiled or run: no tsc, vitest, npm, pnpm, node, commit or push. **Every test row below is written but not run.**

Spec: `docs/specs/pr-description-route.md`. The changed parts are:
- "Hard floors and tunable defaults" (rewritten);
- a new "Ruled divergences" section;
- §3 (full-diff card, split, baseline-taken, open requests);
- §4 (deferred reads, re-issue, Team scope);
- §5 (lapse, observe mode, suspicion readback);
- §6 (connector write, pull brakes, `::1`, graduation evidence);
- the canary job, §9, and both tables.

Also updated: `docs/specs/pr-description-route.eli16.md`, `src/data/awareness/pr-description-route.md`, `upgrades/next/pr-description-route.md` (new CONST6 section, marked not run), and `upgrades/side-effects/pr-description-route.md`.

The union holds 13 distinct findings: 6 Judgment Within Floors items, then 7 single findings under the other standards. Each is listed below with its fix.

## Class fix first: Judgment Within Floors (6 items)

`src/core/trustJourney/prDescriptionTuning.ts` adds new tunables and `PR_DESCRIPTION_TUNING_BOUNDS`. An override above its bound is held at the bound, logged, and reported with `heldAtBound`. The spec now names only five true floors, each with its reason:
- owner approval before any write;
- one write per approval;
- a readback after every write, and no write by a readback;
- no raw edit while the guard is on;
- the journal's replicated entry limit.

| # | Finding | Fix | Files |
|---|---|---|---|
| 1 | Open-request cap of 3 | Now `openRequestCap`: default 3, bound 10, read live at every cap check. `MAX_OPEN_REQUESTS` stays exported as the default. | `AccountPathService.ts`, `prDescriptionTuning.ts`; tests: `approval-request-delivery.test.ts`, `pr-description-tuning.test.ts` |
| 2 | Canary runs per day, fixed at 3 | Now `canaryMaxRunsPerDay`: default 3, bound 8. A per-repository value is held at the bound. Probes are bounded the same way. | `prDescriptionCanary.ts`; `pr-description-canary.test.ts` |
| 3 | Split refused 21 parts, a short final part, and a payload just over 72,000 bytes | <ul><li>Part count is now `splitMaxParts`: default 20, bound 40.</li><li>Parts may be any size. A small edit that has an unused diff approval takes the diff path.</li><li>Size is checked on the real encoded record against `REPLICATED_RECORD_MAX_ENTRY_BYTES` (80 KB, with 1 KB of envelope room), using `splitRecordFits`. Too large gives 413 naming the bytes.</li><li>The `part-fits-one-action-card` refusal is removed.</li></ul> | `TrustJourneyRuntime.ts`; `pr-description-diff-card.test.ts`, `pr-description-diff-card-routes.test.ts` |
| 4 | A second Retry-After was terminal | Deferred reads now have a budget: `readbackDeferredReads` (3, bound 8) within `readbackReadBudgetMs` (24 h, bound 72 h). The count comes from durable pending records. These are reads only, never a write. | `prDescriptionReadback.ts`, `TrustJourneyStore.ts` (`readbackPendingCount`); `pr-description-readback.test.ts` |
| 5 | Graduation rejected fixture evidence | `graduationCaseCoverage` accepts a fixture case only when all of these hold:<ul><li>it has a fixture record;</li><li>it states why the event never occurs in development;</li><li>two distinct reviewers each judged it equivalent, with reasons.</li></ul>At least one case must still be live. | `prDescriptionTuning.ts`; `pr-description-tuning.test.ts` |
| 6 | Loopback accepted IPv4 only | `::1` is now accepted as the canary listener and as the pull source (labelled `[::1]:port`). `::2`, `::` and bracketed config are refused. | `prDescriptionCanaryPull.ts`, `prDescriptionCanary.ts`, `TrustJourneyStore.ts`; canary and canary-pull tests |

## The remaining findings

**7. Signal vs. Authority.**
- **Behaviour kept:** a lapse or an unreachable server still refuses the edit.
- **Reason now stated:** the guard exists to close the raw-edit hole. This is a decision tied to that purpose, not an extension of the emergency-stop exception.
- **Where it is recorded:** the new "Ruled divergences" section.
- **Files:** spec; `prDescriptionGuard.ts` and `prDescriptionGuardCli.ts` (doc comments).

**8. Verify the State, part (a): opaque raw edits.**
- An opaque edit, or one allowed in observe mode, gets a suspicion record plus a scheduled readback against the last known body.
- Results: `unchanged`, `changed`, `no-baseline` or `unreadable`. `changed` and `no-baseline` are raised.
- It is driven by the records, so a restart never repeats a check.
- **Files:** `prDescriptionReadback.ts` (`suspicionPass`), `TrustJourneyStore.ts`.
- **Tests:** 5 rows in `pr-description-readback.test.ts`.

**9. Verify the State, part (b): readiness and canary.**
- Readiness checks the connector's write ability (`connectorWriteAccess`), proven by the canary. It no longer checks the server credential's push permission.
- In the canary, `checkWrite` is optional and is the connector's own check.
- **Files:** `prDescriptionReadiness.ts`, `prDescriptionCanary.ts`, `server.ts`.
- **Tests:** readiness and canary tests, including a row where a read-only server credential is still ready.

**10. A Safeguard Must Leave a Benefit.**
- The full diff now falls back to an attached document through the documents surface (loopback `POST /docs`).
- With neither a private viewer nor the documents surface, readiness answers `observe: true`. The guard then allows and records the edit as `observe-mode-allowed`.
- **Files:** `server.ts`, `prDescriptionReadiness.ts`, `prDescriptionGuard.ts`, `prDescriptionGuardCli.ts`, `TrustJourneyRuntime.ts`.
- **Tests:** the document row in `pr-description-diff-card-routes.test.ts`, observe rows in `pr-description-readiness.test.ts`, and guard and CLI observe rows in `dangerous-command-guard-pr-description.test.ts`.

**11. No Manual Work.**
- A request refused with `baseline-taken` is kept as a `pr-description-waiting` record, and the agent gets the `BASELINE_TAKEN_WAITING` answer.
- On settlement, `onDescriptionSettled` proposes the request itself, once, under the per-PR lock. The readback's `onSettled` hook calls it.
- **Files:** `TrustJourneyRuntime.ts`, `TrustJourneyStore.ts`, `prDescriptionDiff.ts`, `prDescriptionReadback.ts`, `server.ts`.
- **Tests:** the waiting row plus a settlement row covering both sides (held proposes nothing; settled proposes once) in `pr-description-diff-card-routes.test.ts`, and an onSettled row in `pr-description-readback.test.ts`.

**12. Close the Loop.**
- On rebuild, a result with no caller capability gets a re-issued Chief capability, recorded by its sha in `pr-description-chief-reissue`.
- It is delivered privately: with the raise if the result was not raised yet, on its own if it was.
- Closing with it is recorded as `chief-reissued`.
- **Files:** `prDescriptionReadback.ts`, `TrustJourneyStore.ts`.
- **Tests:** a re-issue-and-close row, plus a row showing a result with a caller capability is not re-issued and a wrong capability gets 403.

**13. An Instar Agent Always Serves a Team.**
- Each capability, the Chief's included, reads only the result it was issued for. Presenting several gives their union.
- `?scope=all` gets 403 `wider-view-needs-signed-team-grant`.
- **Files:** `prDescriptionReadback.ts`, `routes.ts`.
- **Tests:** the H rows in `pr-description-readback.test.ts` and `pr-description-diff-card-routes.test.ts`.

**14. No Unbounded Loops.**
- The fixture pull now has a per-source brake: exponential backoff (15 min doubling to 6 h), then a breaker after 5 failures for 24 h, then one half-open try.
- While braked, a pull answers `source-backing-off`.
- All caps and their bounds live in the tuning module.
- **Files:** `prDescriptionCanaryPull.ts`, `prDescriptionTuning.ts`.
- **Tests:** pure brake rows and integration rows in `pr-description-canary-pull.test.ts`.

**15. Framework-Agnostic.**
- `prDescriptionCanaryJob(port, {model, framework, frameworkModel, connectorTool})` accepts any configured model, framework and connector.
- haiku and `github_update_pull_request` are only the defaults.
- **Files:** `prDescriptionCanary.ts`.
- **Tests:** a framework-neutral job row in `pr-description-canary.test.ts`.

## Known limits

- None of the code above has been compiled, and none of the tests have been run.
- The documents fallback reads `POST /docs`'s 201 answer `{id, url}` (shape checked in `documentRoutes.ts`). That route needs a named tunnel; without one it answers 409, the card answers `too-large-change`, and `fullDiffSurface` (which reads only `documents.enabled`) can still report a surface. So on an install with documents on but no named tunnel, observe mode is not reached. Narrowing `fullDiffSurface` to also need the tunnel origin is a follow-up.
