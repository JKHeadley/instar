# CONST11: round 11, a build fix for #4364

Nothing was compiled, run or tested in this round. Every change below is an edit only, and all of them are untested until your run.

## A. The 21 failing unit tests

For each test: whether the code or the test was wrong, and what changed.

| # | Test | Verdict | Fix |
|---|------|---------|-----|
| 1 | readback, lease handover: second acquisition picks up results and closures | code | `deadlines()` now raises closed lines first, every time. The round 10 hold ("an item is already open within the hour") swallowed the closure the older test expects at acquisition. |
| 2 | readback round 10: result pushed to the calling session | test | Written in round 10 and never run. Classification happens at 15 minutes, not 3, so the test now ticks at T0+2+15 min and then heals. The empty "no lease, no push" clause is now its own test, which flips the lease after the readback write. Fixture renamed to `test-caller-session`. |
| 3 | readback A: far Retry-After kept across restarts | test | Rewritten to the round 8/9 rule (no deferred-read count): reads at 4-hour steps, 7 pending, then the read at T0+MIN+28h ends `unknown`. |
| 4 | readback: a result raised to the Chief is not raised again | code | The round 10 mismatch wording dropped "does not match the approved edit". The conflict wording keeps that phrase again. |
| 5 | readback D: a later match against the observed text closes nothing | code | Same wording fix as #4. |
| 6 | readback: closure capability (chief-item) | test | It expected `raised` to equal `[]`, but `noCaller` raises at once. It now expects one line saying "delivered privately … (approval c1)", with no capability in the raised JSON. |
| 7 | readback: merely making a later edit does not close it | code | Same wording fix as #4. |
| 8 | readiness: names each failed condition | test | Stale against round 8: card off, no approval path and no read access each mean the guard observes. It now asserts the observe sentence and no "keeps refusing". The refusal wording is asserted in the transient-failure test instead. |
| 9 | readiness: stale canary | test | Stale wording. It is now "older than its cadence plus 6 hours". |
| 10 | readiness: connector cannot write | test | Round 8 rule: a failed connector observes. The row now has `observe: true`. |
| 11 | canary: fixture-identity preflight | test | Depended on TMPDIR: `tempRoots` drops a root that contains the account home, and only the canonical form is dropped. Split in two. The second call uses `accountHome: '/nonexistent-canary-account-home'` and asserts both refusals. |
| 12 | approval delivery: open-request cap held at its bound | test | Stale: round 7 removed the bound. It now uses cap 12 and fills 13: number 12 awaits acceptance and number 13 is too-many-undelivered. Fixtures renamed. |
| 13 | readLivePullRequest: rate limit with Retry-After | test | Decision 6 added `rateLimited: true`, which the expectation now includes. |
| 14 | round 6 split measure: serialized record plus envelope room | test | Rewritten to the round 7 exact journal line (`splitRecordEncodedBytes(rec,'k','m1') === plain - 3*(64-2)`). The quoted +10 check is kept. |
| 15 | round 7: re-issue reaches every open result | code | The store stamped records with its own wall clock. The readback record, both re-issue records and both closures now pass `at` from the reader's clock. |
| 16 | round 9: a delivered re-issue stays usable | code | Same clock fix as #15. |
| 17 | round 9: an undelivered re-issue backs off | code | Same clock fix as #15. |
| 18 | canary pull: readiness pulls first | test | The pull brake added later blocked the second pull under a clock pinned at NOW. The test now builds its own pull with the moving clock. |
| 19 | fence: the notice counts against the card limits | test | Written this round and never passed: 30 lines made 45 entries, over `MAX_DIFF_CARD_ENTRIES` (40). It now uses 10 lines. |
| 20 | canary: no write access recorded as a failed run | test | Stale against round 6 wording. It is now "the GitHub connector cannot write JKHeadley/instar, checked before dispatch". |
| 21 | tunables: no hard floor is tunable | test | Stale: round 7 made `canaryMaxRunsPerDay` a soft budget. The floor regex no longer lists it, and the test asserts the breaker default is above 0. |

**Also fixed:** the "kept" answers said the re-invocation names "where to read the approved text", but the round 9 message carries the text itself. They now say so. The `openRequestCap` comment no longer claims a ceiling.

**Not run:** the guard test file did not run in your pass (the husky refusal), so its round 11 additions are unproven.

## B. The independent reviewer's fixes

1. **HIGH: handover by evidence.**
   - `server.ts` now wires `leaseHeldSinceMs` from the lease coordinator: `currentLease().acquiredAt` when this machine holds that epoch. A renewal re-signs the same `acquiredAt`.
   - New leaf `src/core/trustJourney/prDescriptionHandover.ts`. It records:
     - the last other holder, from a 15-second lease watch and on every check;
     - every journal exchange, on the same `onJournalExchange` hook the Work Board uses.
   - `caughtUp(since)` is true once an exchange with the predecessor, completed after the lease was acquired, shows that this machine holds the same incarnation of `trust-grant-record` at or past the predecessor's advertised seq.
   - The runtime's `handoverPending()` uses that evidence. It falls back to `baselineHandoverMs` (now a fallback tunable) only when there is no evidence source: replication is off or failure-chunks-only, or no peer is known (`null`).
   - While the handover is pending, admission answers `handover-pending`. The request is kept as a waiting record with reason `handover-pending`, and the approval stays unused. It is never answered `holder-unreachable`.
   - `reinvokeApproved` re-invokes these kept requests once the handover completes, and the drain skips them while their approval is unused.
   - New answer `HANDOVER_PENDING_KEPT`, new AskReason, new ProposeResult status. The route renders it like the other kept results.
   - Tests in `pr-description-dispatch-fence.test.ts`:
     - the fallback path (kept, then dispatched);
     - evidence overriding the clock in both directions, with null falling back;
     - `PrDescriptionHandover` cases: exchange before the takeover, one seq short, wrong incarnation, unrelated peer, no trust stream;
     - two stores racing on one baseline key: the successor claims nothing until the predecessor's claim is applied, then cannot claim that key.
2. **MEDIUM: GH_REPO.**
   - `src/core/prDescriptionGuard.ts` (the guard lives there, not under trustJourney) now carries `GH_REPO` into the repository gh uses. It reads it from:
     - an inline `GH_REPO=… gh`;
     - `env [flags] GH_REPO=…`;
     - an earlier `export`, `declare` or `typeset` in the same command (`unset` clears it, and nested shells inherit it).
   - `GH_REPO` wins over the checkout's remote and loses to `--repo`.
   - A value the guard cannot read leaves the checkout's remote standing, so it is never a way around a refusal.
   - New refusing tests, plus the reverse direction.
3. **MEDIUM: caller binding.**
   - New `src/core/trustJourney/prDescriptionCallerBinding.ts`.
   - The gate hook (in the migrator template, which is always overwritten, so migration parity holds) now sends `sessionId` (INSTAR_SESSION_ID, issued by the server at spawn).
   - The route binds `raisedBy` and `caller` to `sid:<id>` only when that id runs here under the name sent. The split route does the same through `X-Instar-Session-Id`.
   - `reinvoke` and `deliverToCaller` in `server.ts` send only to a running session with that exact id, on the lease holder.
   - A plain name, a spoofed name or a missing id gets nothing pushed. The request goes to the coordinator's path, and the caller's capability still reads its result.
   - New test `tests/unit/pr-description-caller-binding.test.ts` covers spoofed names. The integration fixture now sends `sessionId`, and expects `sid:sess-test-caller`.
5. **LOW: privacy.**
   - Removed from the spec prose: the owner's name, agent names, "Chief", the CMT ids, the commit hashes and the decision timestamps.
   - The refusal header now ends "(PR description route)", and the hook comment no longer has the id or the dates. The tests now assert the new marker, and that no `CMT-` id appears in a refusal.
   - Session-name fixtures renamed to `test-*`.
   - **Kept on purpose, and why:**
     - the `<!-- tracked: CMT-… -->` comments and the carrier-ledger excerpts, because the pre-commit orphan-deferral check and `lint-deferral-carrier-resolvable` require an id with its frozen excerpt;
     - the frontmatter `observedAt`, `review-convergence` and `review-completed-at`, which the paperwork gate parses.

## For your run

- **Re-stamp the spec.** The related-work digest covers the whole spec body, so this round's spec edits (like earlier rounds') need the review stamp regenerated.
- **Check the wiring order in `server.ts`.** `handoverCaughtUp` is read lazily, but `_prDescriptionHandover` is created in the replication block. Confirm that block runs on the same boot path as the trust runtime.
- **Codes added:** `handover-pending` is a new status that the hook will show through `approvalPresentation` (kept, block with message).
