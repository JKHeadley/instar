# Work Board owner lane projection

Tier 1 dark projection checkpoint. This diff introduces a typed input on the Work Board renderer and tests it. No production route supplies the input. The exact decision verifier and activation work require separate review before any live use.

1. Over-block. An unavailable verifier must not be represented as verified absence. Production wiring must preserve the known design and Instar App decisions.
2. Under-block. Without the new input, callers retain the existing lane and My Board behavior. A checked absent decision clears an approval-derived owner wait and an agent-owned mirror.
3. Placement. Derive lane and turn in the shared Work Board projection. The stored fold and execution path remain independent.
4. Signal and authority. The projection accepts a checked result from its caller. It cannot approve, decline, release, or pick up work.
5. Interactions. Preserve active owner questions, completion confirmations, terminal lanes, approval requirements, material hashes and pickup state.
6. External surfaces. This checkpoint adds no route or control. Future production wiring must check owner lists, detail, and My Board together.
7. Multiple machines. The upcoming binding verifier must fail on incomplete predecessor history. This checkpoint makes no peer completeness claim.
8. Rollback. Removing the dark parameter leaves the existing rendering path. No data migration or journal rewrite is involved.

## Account diagnosis in checked Needs You

The checked projection now rejects the account-status producer's explicit no-owner-action declaration before asking any approval provider. An approval-mode repair episode identifies a repair workflow. It supplies no owner assignment or verified in-place decision. This preserves agent/account diagnostics and the legacy Needs You path while blocking these diagnostics from qualifying as approvals under the checked contract.

## 6b. Operator-surface quality

The checked list continues to lead with its genuine in-place actions. Account nicknames, machine details and diagnostics stay on the existing Accounts surface. This change adds no destructive action or new wording at phone width. The existing first-screen suite passed.

The checked Work Board projection excludes both types of checked card from the legacy approval aggregate. Existing callers that do not supply a checked result keep the same aggregate. The future signed binding writer still has to refuse bound cards at the legacy write boundary. This checkpoint changes only the offer.

## Second-pass review

**Reviewer:** independent Codex reviewer (codex-cli 0.172.0, GPT family, no author context), run 2026-11-29 17:05 PT, on the merge of main 3a104913a (final merge parent is main 90a5ffd86) into this branch (tree 2f2e2189, equal to the merge-tree reference based on the parent PR's head 573d143c). Verdict FAIL: findings 1-3 are on 3887's own dark projection and unchanged by the merge; `ownerStartDecision` has no production caller (verified by git grep), so none is reachable; they are deferred to the activation change owned by Design Standards (finding 2 needs a design decision).

**Verdict:** FAIL, with no defect caused by the merge. The checked-in WorkCardStore.ts and workBoardViews.ts are byte-identical to this branch before the merge, and main changed one unrelated line in dashboard/console/work-model.js. The findings concern this PR's own dark projection, which no production caller supplies yet:

1. Medium: with `ownerStartDecision: 'absent'`, a `not-started` card from a verified non-owner requester leaves `notStartedCards` but still lands in `waiting-on-you`, counts in `waitingOnYou`, and appears in My Board's `own` section (`laneFor` in WorkCardStore.ts handles only `needs-approval` and mirrors).
2. Medium: the console still offers a primary Approve button on a checked card, because `cardActions` in work-model.js keys on `status === 'needs-approval'` and the renderer gives the client no checked-decision field. Removing the card from the bulk aggregate leaves the per-card legacy approval offer.
3. Low: the mirror test never creates the open owner question it says it preserves, so it would still pass without the `!f.openQuestion` guard.

Ruling (Design Standards, 2026-11-29): findings 1-3 are on 3887's own dark projection and unchanged by the merge. `ownerStartDecision` has no production caller (verified by `git grep` on the merged tree: it appears only in WorkCardStore.ts, WorkBoardService.ts and workBoardViews.ts, plus the unit test), so none of them is reachable. They are deferred to the activation change owned by Design Standards (finding 2 needs a design decision). The verdict stays FAIL. The merge itself is a clean text merge with main's code paths intact; main's later commit 90a5ffd86 (never-silent undelivered reason, #4025) touches none of this PR's files and was folded into the same merge.

**Reviewer:** fresh Codex reviewer (OpenAI gpt-6.2-sol, session 01a22a42-8a1c-74c2-8178-b3d87b570de6), started 2026-11-29 18:23 PT by Design Standards on the M5, read-only on a clean checkout of exactly 5b44e388c, with no author context beyond the three findings and the ruling. It is a different reviewer from the one that returned FAIL and checked the caller list itself. VERDICT: CONCUR. It confirmed all three findings as real. It found no production path that supplies ownerStartDecision or makes checkedOwnerLane true, with needsYou.ownerAdmission.enabled off or on (workBoardRoutes.ts:189-196 extraFor omits it; routes.ts:3497-3516 installs only the Needs-you provider). It found no reachable change compared with main in WorkCardStore.ts, WorkBoardService.ts, workBoardViews.ts or work-model.js, so deferral is safe. The fixes are due in the activation change before any production caller supplies a checked decision (tracked as CMT-2509). Qualification on finding 2: a dedicated client field is one option, not necessarily the only one.
