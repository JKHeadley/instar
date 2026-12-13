# CONST12: round 12, a build fix for #4364 (the test-turn-2 failures)

Nothing was compiled, run or tested: these are edits only. Of the 26 failures, 21 are fixed by edits I traced. The canary run-record 409 is not diagnosed, and four more rest on guesses I could not confirm without a run (marked "not confirmed" below).

## The cause of most failures: not the round 11 gates

The handover check and the session binding cause none of these failures:

- **Handover check.** With no lease coordinator the epoch is 0, so it never waits.
- **Session binding.** The integration harness already sends `sessionId` and lists that session as running.

The real causes, in order of reach:

1. **Owner acceptance.** On main, approval waits now reflect owner delivery (cb9e42909e). Until the owner accepts the chat once, the first card is only `awaiting-acceptance`, and nothing appears in `sent`. Integration tests that never accepted could not see a card.
2. **A production bug: record keys with a slash.** Description record keys carried `owner/name`. The replicated journal refuses a path-shaped record key (`validateReplicatedEnvelope`, `isPathShaped`). So on any journal-backed store, the baseline claim failed, and with it every description dispatch. That is the E2E `ask`.
3. **Stale tests.** Several tests were written before decisions they now contradict:
   - main dropped `requestId` from the hook answer;
   - decision 2 removed the delivery-reserve floor;
   - round 7 split the canary budgets, lists open results whatever their age, and caps one split record at 80 KB;
   - the 40-entry card limit.

## One line per failure

| Failure | Verdict | Fix |
|---|---|---|
| unit, guard: `env -u FOO GH_REPO=… gh` | code (round 11) | `inlineGhRepo` now skips env's value options (`-u` `-C` `-S`) together with their values. |
| unit, guard parity: template carries the shim once | code (round 11) | My round 11 hook-comment edit changed the shim but not `src/templates/hooks/dangerous-command-guard.sh`. The template now matches it byte for byte. |
| unit, readback lease handover: closure listed 2, expected 1 | code (round 11) | Closures moved back to after the open raises, with no hold. Listed first, every later raise in the hour re-sent them, because `raise` re-sends the whole item. |
| int, long edit: `block` where `ask` | test | The "one use" call happens while the first dispatch holds the baseline, so the request is kept (round 6). It now asserts `block`/`baseline-taken` and `dispatched === 1`. |
| int, baseline-changed: reason missing "changed after the owner approved" | code | Main's presentation replaced a sent card's own words with a generic sentence. `approvalPresentation` now appends `ask.message` for a sent card (only the description route sets it; no code or request id). |
| int, restored baseline: `requestId` missing | test | Main removed `requestId` from the hook answer on purpose (a unit test forbids it). It now asserts `approval: { status: 'sent' }`. |
| int, previous-text replacement: `requestId` missing | test | Same fix as the row above. |
| int, lock wait counts against the budget: 2 reads | test | Decision 2: a measured reserve has no floor, so it is tiny here. The first read now outlasts the whole forwarded deadline (`+200`). No extra re-read exists. |
| int, transient read failure drained: awaiting-acceptance | test | The owner accepts first (`accept()`). |
| int, paused request resumes: awaiting-acceptance | test | Accept first. |
| int, drained through dispatch: awaiting-acceptance | test | Accept first. |
| int, round 9 unreachable session: unreached 0 | test | Accept first. The card was never sent, so nothing was approved and nothing was re-invoked. |
| int, kept request durable: awaiting-acceptance | test | Accept first. |
| int, round 7 queue: wrong message | test | Accept first. Unaccepted, the first card takes a chat-undelivered place, so the second hit that cap instead of `queue-full`. |
| int, read budget 5983 > 3000 | test | The forwarded bound held only with no delivery sample (decision 2). Split into two tests, each a first call on a fresh runtime, with a lower bound added to both. |
| int, canary run record: 409 | not diagnosed | The 409 body was not in the receipt. The assertions are reordered so the body (the refusal's reason) comes first. Likely candidates: `card-not-delivered` (acceptance or card record) or `not-approved`. Please send the body from the next run. |
| int, canary no write access: wording | test | Round 6 wording: "the GitHub connector cannot write JKHeadley/instar, checked before dispatch". |
| int, canary breaker: daily-run-cap | test | Round 7: card-step failures are read-only and count against the probe budget (12 a day). At +7h the preflight answers `probe`/`breaker-open` with `probesLeft: 9`. Not confirmed: the receipt did not say which field differed. |
| int, results list: open has 2 | test | Round 7: open results are listed whatever their age. It now expects `r-open` and the 8-day-old `r-old`. Not confirmed, same reason. |
| int, full-diff with a private view: card undefined | test | Accept first. |
| int, full-diff with documents: card undefined | test | Accept first. |
| int, split part 2: too-large-change | test | Part 2 changed 15 lines in two hunks against part 1, over `MAX_DIFF_CARD_ENTRIES` (40), so the code was right. Part 2 now changes 5 more lines. |
| int, split part 2 not approvable: card undefined | test | Same fixture fix as the row above. |
| int, split 21 parts: 413 | test | 21 full 6 KB parts are about 130 KB, over the 80 KB split-record limit (round 7's own rule). Short parts on a short live description now test the count. |
| int, split exact journal line: 413 | test | Two 37 KB pads plus two 6 KB bodies are about 87 KB, so that fixture could never fit. It now uses `[NEW, pad(60 KB)]`, about 73 KB, and part 1's card fits. The over-limit case is unchanged. |
| e2e: `ask` where `proceed-once` | code | The slash-key bug. `repoKeySegment()` writes `owner~name` in the baseline-claim, canary, canary-probe and canary-pull keys. Key tests updated, and a test added that the claim key is not path-shaped. |

The e2e fixture also now runs its session under a server-issued id and expects `caller: 'sid:sess-e2e'`. This is the round 11 binding, and that assertion comes later in the test.

## The coordinator's hypotheses, checked

- **"The fallback blocks a single-machine server that just took the lease."** It does not. A missing lease coordinator gives epoch 0, and the handover check never waits on it. In production, `leaseHeldSinceMs` is the lease's acquisition time. A single-machine install with a coordinator does take the 2-minute fallback after a takeover. That is by design, and the request is kept, not refused.
- **"Split size cap too low."** The route body cap (84 KB) sits above the largest record the journal admits (80 KB). The two tests exceeded the journal limit itself.
- **"Extra conditional re-read spends the budget."** No: both reads came from the second call having budget left (decision 2).

## Also

- The spec now documents the `owner~name` key segment.
- **Upgrade note.** A claim written under the old slash key on a local-file store is still found by `baselineHold`, which reads fields, not keys. A journal store could never have written one.
