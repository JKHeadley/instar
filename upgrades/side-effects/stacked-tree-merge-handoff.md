# Side-effects review: compare handoff proof with live main

**Date:** 2026-12-11  
**Author:** Echo, Increasing Throughput  
**Class:** verifier and merge-flow correction  
**Spec:** `docs/specs/local-verify-stacked-tree-handoff.md`

**Change class:** correction — corrects: observed: a green PR tested on current main was refused because the handoff compared its tested base with stale PR metadata — surface: Local Verify merge handoff and safe-merge act-time guard

## What changed

A proof-bearing merge handoff now compares its tested base SHA with an authenticated read of the repository's live `refs/heads/main`. The PR's `baseRefOid` can describe an older base from when the PR was opened, so it remains audit context and is not treated as the current branch head. The service checks live main at handoff admission and again before dispatch. `safe-merge` checks the PR's open/base-branch/head/hold fields and live main, then reads main health last before asking GitHub to merge. Missing or changed evidence refuses the shortcut. The existing landed-tree comparison remains the final check for a base movement during the network interval after the last read.

## Over-block

A transient GitHub API failure or unparseable main reference refuses the handoff and incurs the existing full-verification fallback. That is an acceptable delay because the proof cannot be trusted without the current base.

## Under-block

GitHub offers a head pin but no atomic expected-base pin. A foreign merge can still land between our final main read and GitHub processing the merge. The existing post-landing tree comparison gives no credit to a different tree, writes the named mismatch audit, and queues a full main verification. The PR may briefly land before recovery, as on the ordinary merge path.

## Level of abstraction

This belongs in the merge watcher and `safe-merge`, where current remote state is checked immediately before the operation. The PR base field is useful metadata but is not a live-main authority. The Local Verify proof still decides whether the tested content is eligible for handoff.

## Signal versus authority

The live-main read is an input to the existing merge authority. An unreadable or changed value blocks only the shortcut and falls back to a full run. It does not grant merge authority or bypass health, hold, lease, proof, or credit checks.

## Interactions

The handoff path now performs live-main reads at admission and act time. The final safe-merge read order is PR state, live main, then Local Verify health, so a health change during the GitHub reads is observed before merge. Landed-tree comparison remains authoritative after the merge. No retry-history or baseline persistence behavior changes.

## External surfaces

There is no new public route or configuration. Proof-bearing handoffs issue an authenticated GitHub read for `refs/heads/main`. A failed API response causes a safe full-run fallback. Release note text describes this correction to merge behavior.

## Multi-machine posture

The lease holder performs the handoff checks using its authenticated GitHub runtime. All verifier machines continue to use the same merge authority; no new machine-local state is added.

## Rollback cost

Reverting the change restores comparison against the PR's recorded base metadata. That can strand a PR tested on the current main and force a duplicate full verification. No durable data migration or cleanup is needed.

## Verification and review

Focused tests cover a PR with stale base metadata accepted when live main matches, a moved live main refused at admission and act time, an unreadable live-main read, and main becoming unhealthy during the final PR/main reads. The safe-merge guard test asserts health is read last and that no merge callback runs after that change. Focused tests passed: 101 tests; TypeScript passed. The full Turns screen is pending on the exact final tree.

## Second-pass review

**Reviewer:** Scaling the Test Line

Scaling concurred on exact current-main tree `a6f49241601c0d60e1778f78ca64252a85cb36ba`. It verified that the handoff reads PR state/base branch/head and authenticated live main, compares the expected SHA against live main while treating PR base SHA as audit-only, then reads health last. Unreadable evidence, changed main/head/base branch, a hold, or unhealthy main prevents merge. Admission and act-time checks remain, and the post-landing tree comparison still bounds the unavoidable network window. No concrete harm found; static review, no tests run by reviewer.
