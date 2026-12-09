# CONST5 report: spec-author decisions A to M

Scope: PR #4364 (PR description route), worktree only. Per the task rules, nothing was compiled or run: no tsc, vitest, npm, pnpm, node, commit or push. All edits are by reading and editing only, so **every test row below is written but not run**.

Spec: `docs/specs/pr-description-route.md` (new "Hard floors and tunable defaults" section; §1, §3, §4, §5, §6, the canary job, §7, §8, §9, the Maturation plan, both tables, Frontloaded Decisions, the symbol-vs-state table and the multi-machine posture rewritten where each decision touches them). Also: `docs/specs/pr-description-route.eli16.md`, `src/data/awareness/pr-description-route.md`, `upgrades/next/pr-description-route.md`, `upgrades/side-effects/pr-description-route.md`.

## A. Hard floors and tunable defaults
- Code: new `src/core/trustJourney/prDescriptionTuning.ts` (`PR_DESCRIPTION_TUNING_DEFAULTS`, `resolveTuning`, `bindPrDescriptionTuning`, `tuning`/`tuned`, `tuningBasis` with `source: default|config` and `floor: false`, one log per override value, `graduationThresholds` with a waiver reason). Bound in `src/commands/server.ts`. Readback, readiness, canary, canary pull and the diff module read their numbers from it. Durable pending read: `pr-description-readback-pending` record, written on a far Retry-After, restored on rebuild, used by `nextReadAt` and by the canary settle. Reserve: an EWMA over 20 samples × 1.2, capped at 75% of the deadline (`deliveryReserve(samples, operator, deadline)`). Graduation defaults are aligned to the spec's decision 18 (3 days, 5 cards). The unused 2-hour Retry-After cap tunable was removed.
- Tests: new `tests/unit/pr-description-tuning.test.ts`. EWMA and deadline-share rows in `tests/unit/pr-description-dispatch-fence.test.ts`. Durable pending read rows in `tests/unit/pr-description-readback.test.ts` and `tests/unit/pr-description-canary.test.ts`.

## B. Title-only allow writes `title-only-allowed`
- Code: `src/core/prDescriptionGuard.ts`. This writes a record for every title-only path: `gh pr edit --title`, gh api PATCH, curl PATCH, and GraphQL with no body. If the same command also has an unverified edit, that record wins. The CLI posts the record kind. The routes raise a degradation only for unverified edits.
- Tests: `tests/unit/dangerous-command-guard-pr-description.test.ts`. Added the `ALLOW_RECORDED_TITLE_ONLY` list, a row for another repository (allowed, nothing recorded), a precedence row, a not-ready row and a CLI post row.

## C. A match proves the bytes are present, not who wrote them
- These are now the spec's own wording, no longer attributed quotes. Edited in five places in the spec: §4 Record, §6 "Not checked by readiness", Frontloaded 7, the symbol-vs-state table and the upgrade notes. Also edited in the code headers of the readback and readiness modules.

## D. Only a linked replacement suppresses escalation, at most 24 h
- Code: `prDescriptionReadback.ts`.
  - `replacementProgressing` counts only a linked replacement: same `oldBodySha`, with `replaces` naming the approval.
  - `readbackChiefStep` checks the cap first.
  - `closeFollowedUp` closes a result only for the linked replacement. It writes `closedVia: 'linked-replacement'` and `replacedBy`.
- Tests (readback unit):
  - a linked card holds the escalation;
  - an unlinked card, or one from another baseline, does not;
  - the 24 h cap;
  - an unlinked newer dispatch no longer holds it;
  - a linked match closes the result, with the closure record checked;
  - an unlinked match closes nothing;
  - the chief-step rows.

## E. Caller capability minted at proposal time
- Code:
  - `TrustJourneyRuntime.mintCallerCapability` writes the `pr-description-caller-capability` sha record.
  - `routes.ts` returns `callerCapability` only in the caller's own evaluate or split answer.
  - The readback copies the sha through consumption → request.
  - `deliverToCaller` and `freshCardPending` are removed. The Chief's capability still goes to the Chief's private item.
  - Self-action model: the caller notify is dropped.
- Tests:
  - readback unit: the helper mints at dispatch, plus a recorded-sha row;
  - integration: the capability is returned once and only its sha is stored, a dedupe returns none, and no-change returns none.

## F. No attributed quotations; the lapse rule is the spec's own
- Removed:
  - the two verbatim basis quotes;
  - the lapse-ruling quote;
  - "the Chief's correction" as the guard's authority.
- Code comments and test names no longer cite a "lapse ruling". Touched: `prDescriptionGuard.ts`, `TrustJourneyStore.ts`, the readiness test and the guard tests.

## G. GraphQL refusal only on parsed body
- Code:
  - `graphqlParts` / `graphqlUpdateEffect` (string literals stripped; gh nested fields and curl `variables` parsed).
  - Node ids are also read from inside the parsed input variable.
  - Every other case is allowed and recorded as `unverified-raw-edit`.
  - The offline refusal is stated in §5 as a deliberate exception.
- Tests:
  - refuse rows: nested gh fields and curl variables carrying body;
  - title-only rows: parsed variables without body, and a "body:" inside a string;
  - unverified rows: a raw-string input variable, and variables from a file.

## H. Results scope
- Code: `readbackResultsVisibleTo` and the results route (`X-Readback-Capability`, `scope: all|own`).
- Tests: a unit row covering Chief, own, none and wrong. An integration row for the same over HTTP. The existing integration list now sends the Chief's capability.

## I. Split parts and the full-diff card
- Code:
  - `pr-description-split` record and fold, plus `split`/`fullDiff` on the change. `proofSubject` binds both. Reader version is 4.
  - `runtime.proposeSplit` and `POST /github/pr-description/split`.
  - The predecessor is named on the card. The apply step is gated on the predecessor's `match`. `onDescriptionMatch` auto-proposes the next part.
  - Full-diff card: a summary, a private view link (`publishFullDiff` via the viewer and tunnel), and a binding to the new body's sha256 and the view's sha256.
  - The `tooLargeChangeMessage` names both routes.
  - CMT-3091 is now an improvement, not a gate.
  - "Owner edits GitHub directly" is removed everywhere.
- Tests:
  - diff-card unit: the message row and the full-diff markdown and entries;
  - integration: full-diff with and without a view; split part 2 proposed on match, naming its predecessor and owner-approved; part 2 not approvable before the match; refusals.

## J. Orphan baseline claims
- Code:
  - `store.orphanBaselineClaims`;
  - readback `releaseOrphanClaims` on the holder: `claim-timeout`, released by `recovery-index`, with a default of 10 min.
- Tests (readback unit):
  - claim only → crash (a fresh store and reader) → not released at 9 min, released at 10 min, released once;
  - a dispatched claim is never released;
  - a non-holder releases nothing.

## K. The fixture's own machine pulls; the record replicates
- No blocker. Standbys can write this record type: the replicated emitter has no holder check, and only claims and dispatch resolutions are fenced.
- Code:
  - pull records carry `machine` and the key includes it;
  - `pullAll` runs on a timer on every machine (`canaryPullTimer` in `server.ts`);
  - `pullForReadiness` and `records()` read other machines' replicated records.
- Tests: four new canary-pull rows.

## L. Probe counts and the half-open state are persisted
- Code: `pr-description-canary-probe` records (`probe-pass`, `half-open` with `halfOpenUntil`, each with an explicit `at`). `passedProbes` and `halfOpenUntil` read from the store.
- Tests:
  - the window survives a restart and a reload;
  - a restart with no recorded pass demands a probe first;
  - the probe budget is counted from the store.

## M. Canary config as a list, with per-repository budgets
- Code:
  - `parseCanaryTargets` and `targets` deps (the legacy single target becomes a one-entry list);
  - `preflight(repository)` with `repository-has-no-canary-pull-request`;
  - per-repository `maxRunsPerDay` (may only lower the 3-run floor) and `maxProbesPerDay`;
  - routes take `?repo` or `repository`.
- Tests:
  - budget rows on both sides;
  - `parseCanaryTargets`;
  - multi-target records, budgets and readiness per repository.

## Not done, with reasons
- **No compile or test run.** The task forbids running tsc and tests, so none of the rows above has been run. They need a booked run before anything relies on them.
- **Review stamp.** The spec's design text changed after its convergence stamp, so the review digest must be re-stamped before approval is relied on (noted in the front matter).
- **Stated limits, by design:**
  - a split part must be too large for an ordinary call;
  - all parts together are capped at 72,000 bytes, one replicated journal entry;
  - a later, auto-proposed part has no caller capability, so its result reaches the Chief at once;
  - a full-diff card needs a private view with a tunnel, otherwise the answer stays `too-large-change`;
  - the 3-run canary floor cannot be raised by config;
  - a pull record's `machine` field is the writer's own claim. Readiness is a signal, not authority.
