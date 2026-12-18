# Side-Effects Review — a tested change keeps its credit when a release commit lands under it

**Version / slug:** `release-local-proof-credit`
**Date:** `2026-12-18`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Scaling the Test Line (non-author)`

**Change class:** correction — corrects: https://github.com/JKHeadley/instar/pull/4750 — surface: a PR whose tested base is overtaken only by a release commit lands, and main is credited, from its tested run instead of a second full run

## Summary of the change

Every landing on main is followed within minutes by a release commit (`chore: release vX [skip ci]`) that changes only version lines and release notes. A PR tested on the main before that release is then "behind main". The local verifier already had a rule for this: credit the tested run when the PR's merge on live main differs from its tested merge by exactly the certified release change. It read that difference from GitHub's cached merge preview. After a release commit that preview can stay stale through every read (both previews read on 18 Dec named an older first parent, and #4756's stayed stale through all three reads), and the tested merge tree, made by a local run, does not exist on GitHub at all. So on 18 Dec the rule did not fire. Every landing cost the runs in flight a second full run, and on 18 Dec #4750 landed onto a release and was credited only by hand.

`src/localVerify/releaseLocalProof.ts` (new) computes the same evidence locally, in an isolated scratch repository under the verifier's own folder:
1. the tested merge again, which must equal the run record's merge tree exactly;
2. the prospective merge of the PR on live main, which must be conflict-free;
3. the release delta between the two trees, which the caller compares with the certified release digest.

It checks out no candidate code, runs no hooks or merge drivers, writes only inside its scratch folder, removes the scratch afterwards, never throws, and runs one at a time.

`LocalVerifyService.ts` uses it in two places:
- **Merge hand-off:** when GitHub's preview is stale or unreadable, the local proof decides. The PR is read again after the calculation (open, to main, at the tested head, cleanly mergeable). If GitHub's preview has meanwhile become current, its tree must equal the local prediction.
- **Main credit after the landing ("release-carried"):** a change tested on T, then a certified release R on T, then the change landed on R. The evidence is stored under T, not R, so main got no credit. Now, only when there is no direct evidence, the credit links T's evidence through exactly one certified release and recomputes the proof from the exact commits every time. The stored receipt records the release, the tested base and the tested tree, and a restart proves it again before restoring it. A carried run never becomes the baseline, and one credit is charged.

`peerTrust.ts` validates the new receipt field. `localVerifyWiring.ts` passes the verify root and repository URL.

Anything that does not prove out falls back to the ordinary full check. Allowing a PR whose parent is one release behind to be published and admitted is not part of this change.

## Decision-point inventory

Two places where a pass is credited across a release commit: the merge hand-off, and main credit after the landing. Both credit only on an exact digest match recomputed from the exact commits.

## 1. Over-block

Every failure (busy, fetch, timeout, shallow history, missing objects, conflict, unsupported merge output, unreadable delta) returns no proof, and the run falls back to the ordinary path: a full check. Nothing is refused that was allowed before.

## 2. Under-block

The proof credits only a delta equal to the certified release digest, so a non-release change between the tested base and main is never credited. The PR is re-read after the calculation, so a head change or a close during the two-minute limit gives no credit. The existing parent and local refresh guards still apply to main credit.

## 3. Level-of-abstraction fit

It uses the same merge call as the runner (`merge-tree --write-tree`) and the existing `releaseDelta`, in the stale-preview proof's isolation.

## 4. Signal vs authority compliance

The credit decision already existed. This supplies its evidence from the exact commits in place of GitHub's cache. No new authority.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

One scratch repository at a time under `<agentHome>/.worktrees/.verify`. A leftover older than 10 minutes is removed at the next call. A fetch of the three exact commits is made only when objects are missing, and is bounded at 90 s (120 s in total). New audit rows: `merge-handoff-release-proof` with `source: local` and `main-release-carried-proof`.

## 6. External surfaces

None beyond the audit rows above. No route, config key or migration.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local: each verifier proves from its own clone and scratch folder. A carried receipt is re-proved on the machine that restores it.

## 8. Rollback cost

Revert the commit. A stored main-credit receipt may carry a `releaseCarried` field. The older validator ignores unknown fields and still checks the receipt's head, tree and age, so the receipt is either honoured as an ordinary local-run credit or replaced at the next full run. No stored data needs repair.

## Migration parity

None needed: server code only, picked up on update.

## Unverified, stated plainly

The local proof has not yet credited a real landing; the first release that lands under a tested PR after this ships is its first live use. Unit, integration and end-to-end tests cover the proof, the hand-off, the carried credit and a restart.

## Seen before

- **Searched:** the local-verify stale-preview, release-delta and merge hand-off records.
- **Found:** 2026-12-13 (#4665), the stale-preview proof for stacked runs, which proves a stacked tree locally because GitHub's preview is stale for it; 2026-12-16 (group commit a0e317f7), the certified release delta, read from GitHub's preview.
- **Differs:** this computes the release delta locally from the exact commits, because GitHub's preview can stay stale through every read after a release commit, and it carries the credit across the release to main.

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. Holds r1 (dad63f55) and r2 (e6049c49) were fixed; the r4 code was read and the split (local release proof alone) was concurred (38c768e5); the code concurrence is Scaling's. Ladder Operations read the screen inputs, freshness and operational readiness (99fe154f).
