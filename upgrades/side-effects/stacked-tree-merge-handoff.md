# Side-effects review: reuse a full run for the exact stacked landing tree

**Date:** 2026-12-11
**Author:** Echo, Increasing Throughput
**Class:** verifier and merge-flow correction
**Spec:** `docs/specs/local-verify-stacked-tree-handoff.md`

## Change

The Local Verify service now reads the authoritative remote main head while its existing merge hold is active for every main-based hand-off; it never uses the cached observation to skip this read. If remote main still equals the recorded base, the normal full green may hand off with that exact base SHA pinned through the act-time checks. If main moved, the service accepts the stacked hand-off only when the tested base tree still matches current main and GitHub's current prospective merge has the recorded PR head as a parent and an exact tree match with the successful run's `mergeTree`. Missing, stale or changed evidence falls back to a fresh full run.

The merge watcher carries the expected base SHA through its act-time PR read for both current-base and stacked hand-offs. It refuses a changed base or unhealthy main. `safe-merge` receives that expected SHA and immediately rereads the PR base, head, state, draft/hold state and main health before asking GitHub to merge. The publisher still cannot pin a base atomically. If a foreign merge lands in the remaining network window, the service compares the landed tree with the tested tree. A mismatch receives no credit, is audited as `stacked-landing-tree-differs`, and queues a full main verification.

## Benefits and risks

The exact second run can move to merge without another full local verification, recovering roughly one 31-minute run for that overlap. A prospective merge that is empty, still computing, unreadable, or based on any other head cannot qualify. A changed base, head, lease, health state or hold refuses the shortcut.

The residual read-to-merge race is the same race ordinary merges already have: GitHub offers a head pin but no atomic expected-base pin. A different resulting tree is detected after landing and takes the existing full-main recovery path. A same-tree landing with a changed base commit is still rejected unless the existing base-tree and landing checks establish the tested content.

No user-facing API or configuration changes. No durable state is added. The merge runner passes the optional `--expected-base-sha` argument for both current-base and stacked hand-offs; old safe-merge installations that do not advertise the capability refuse that attempt. Current-base records keep the ordinary full-run eligibility and credit rules; only stale-base stacked records need the stricter prospective-tree proof.

## Verification and reviewer cases

The unit coverage includes exact-tree acceptance; unequal tested/current base trees; unequal prospective tree; first PR not landed; failed remote and prospective reads; changed head/base; a 45-second stale-cache replay; lease, hold and red-main changes; and post-landing mismatch with the named audit and full-run fallback. The restacked tests also replay a positive prepared stacked credit (`credits a prepared stacked landing when the actual base tree and landing tree match the proof`) and the negative durable guard (`refuses a proven stacked credit if last green changes from the actual landing parent before health commit`), which confirms zero credit and a queued full check. The safe-merge tests cover the expected-base CLI value, valid and moved base/head, unreadable base, draft/hold/state checks and main-health refusal. The merge-runner test verifies capability-gated forwarding of the base SHA.

The first Laptop screen of the all-main proof path reproduced eight failures: ordinary current-base hand-offs were being routed through the strict stacked-proof eligibility checks. The corrected implementation keeps current-base records on the ordinary full-run path after a fresh, double-read base check and carries that base SHA to act-time checks; only a moved base uses strict stacked proof. The Mini focused screen passed 208/208 unit tests and 18/18 integration tests, with TypeScript 0. The Laptop full screen passed: unit 16,917/16,920 (three pending), integration 271/271, e2e 280/280, TypeScript 0 and lint 0. The ratchet was then restored to baseline (LocalVerifyService 39 to 39; serviceSeams 0 to 0) with comments on fail-closed catches; focused files, TypeScript and lint passed again. Release note `upgrades/next/stacked-tree-merge-handoff.md` is a records-only addition and does not change screened source or tests.

## Rollback

Revert this car. Stacked handoffs then return to the stale-base full-run path; normal PR merges retain the existing proof and recovery behavior. No migration or manual cleanup is needed.

## Decision review

**Over-block.** This refuses a shortcut when the prospective merge commit is empty, still computing, unreadable, or has a stale base or head, even when the eventual content might have matched. That costs a full verification but does not reject or merge a change. Existing review, hold, code-owner, CI and main-health rules still decide whether GitHub may merge.

**Under-block.** GitHub does not offer an atomic expected-base pin. Another merge may land after the final base read and before GitHub processes this merge. If the actual landing tree differs, the landed change may briefly be on main before the service denies credit, audits `stacked-landing-tree-differs`, and immediately queues a full current-main run. This is the same residual read-to-merge race and recovery used by ordinary merges; C does not make the window wider. The shortcut cannot prevent the temporary landing.

**Level of abstraction.** The Local Verify service owns the proof that a full run still covers the prospective tree. The merge watcher and `safe-merge` repeat the live health, hold, PR-head and base checks at their existing authority boundaries. The publisher has no atomic base compare, so the landed-tree check remains authoritative after merge.

**Signal and authority.** The prospective-tree result is evidence for the existing merge authority. It is strict and fail-closed: missing evidence asks for a full run, and equality never overrides a red main or open hold. The existing signed-import or exact local-run proof, verifier, policy, Node, complete-lane and audit-input checks remain required for credit.

**Interactions.** The merge hold stays active while proof reads run. A failed read or any changed lease, head, health or hold releases the hold and requests a fresh full verification. A successful handoff retains the existing queue pause. The actual landing comparison either allows the existing equal-tree credit path or triggers a full current-main run. The candidate proof is in memory only; a restart loses it and takes the full-run path.

**External surfaces.** The implementation adds GitHub reads for the current base, PR state, and prospective merge commit, plus the optional `--expected-base-sha` safe-merge capability. It changes neither public APIs nor configuration. The timing of GitHub's prospective merge computation is outside our control; bounded rereads followed by a full-run fallback handle that uncertainty.

**Multi-machine posture.** The decision runs on the current Local Verify lease holder. The proof candidate is process-local by design and is never replicated to peers; after a restart or lease change, the candidate is discarded and a full run is required. Each machine must have a safe-merge version advertising the expected-base capability before it can publish a stacked handoff; an older installation refuses the shortcut.

**Rollback cost.** Reverting this change restores the previous stale-base behavior, which sends the second change through a full local verification. No durable data migration or cleanup is needed.

## Second-pass review

**Reviewer:** Scaling the Test Line

Scaling's concurrence carries to exact records-only tree `88795b8d952b8cbac30f9e6cbf266e88c619bdf8`. That tree adds the release note, updates this review record and refreshes the trace; source and tests are unchanged from the reviewed comment-only tree `ce8bb0e284947fd72cfbca3b584c0152263c5146`. The reviewer confirmed the release note accurately describes current-base pinning, strict proof for moved-base cases, and full-verification fallback on mismatched or unavailable evidence. The underlying implementation review confirmed every main-based hand-off holds the queue and double-reads authoritative main. A still-current base is pinned through watcher and safe-merge while retaining ordinary eligibility; a moved base requires strict eligibility and prospective-tree proof. The pre-call check covers base, health, generation and lease; refusal releases the owned hold, audits and requests a fresh verification. This was static review; Scaling did not run tests.

After #4580 merged as main `e12d602221b04a8c159b3aa199f1342dc26a20fa`, the stacked change conflicted at the parent-last-green check. #4580 adds a fresh `lastGreenHead` comparison. The resolution moves that comparison until after the landing record identifies whether an exact stacked candidate exists: ordinary credits still require the parent to equal `lastGreenHead`, while an exact stacked candidate proceeds through the existing parent-tree proof and still must pass the durable pre-commit guard requiring `lastGreenHead` to equal the actual landing parent. Retry-history, independent-baseline, lease, complete-lane and health gates from #4580 remain in the combined path. This hunk changes the gate's placement so stacked evidence can be considered; it does not relax the durable parent-health check. The restacked tree adds those two boundary tests. Scaling concurred on exact staged tree `b7597f411e996db63f28c488a9611dc69cbc7fd8` at 10:38 PT. The reviewer confirmed that only a matching prepared candidate bypasses the early ordinary-parent check, that landing and parent trees must match the tested proof, and that the final durable health guard still requires the actual landing parent to be last green. It found no unproven-credit path. This was static review; Scaling relied on the reported 290/290 focused unit result and did not run suites.
