# Side-Effects Review — One Release-Equal Proof Across Any Number of Certified Releases

**Version / slug:** local-verify-release-chain-proof
**Date:** 2026-12-18
**Author:** Echo, Small Failures
**Second-pass reviewer:** Scaling the Test Line (non-author)
**Change class:** capability — ladder: not applicable: no config flag, and the proof is used only where a pass across a moved main is already offered for credit (one certified release today), and every case it cannot prove falls back to the existing ordinary run

## Summary of the change

Tier 1. Today a passing run counts on a moved main only when main moved by exactly ONE certified release commit. Every landing is followed about 14 minutes later by a release commit. So a pass that crosses two releases, or a stacked dependent whose base landed and was then released, loses its run.

This change applies one rule to any number of certified releases (Chief 884b32ec). Live main must equal the tested base followed only by certified release commits. Each of those releases is proven exactly as a single release is today, and the car's merge on live main must differ from its tested merge by exactly their combined change. Anything the rule cannot prove falls back to an ordinary run.

- New `src/localVerify/releaseChain.ts` (pure):
  - `walkReleaseChain` steps from main back to the tested base through sole parents, at most 12 steps. Every commit must be a certified release.
  - `composeReleaseRows` combines the releases path by path, keeping the first old blob and the last new blob. It never combines digests.
- `releaseDelta.ts`: `releaseDeltaRows` returns the rows behind the digest. The checks are unchanged.
- `releaseLocalProof.ts`: an optional `releases` list. Each release's sole parent is re-read with the scoped `log` read, and each release's own delta is computed locally. `decideReleaseChainProof` credits only when:
  - the tested tree is the record's;
  - every per-release delta equals its certificate;
  - the car's delta equals the combined one.
- `LocalVerifyService`: the merge hand-off proof, the landing credit carried across releases and its startup re-proof all use the walk. One release follows the same path as before.
- Stacked dependents (release bridge): when the base's merge commit is no longer live main, `stackMergedProof` walks back through certified releases to the commit whose tree is the base's verified merge. It then:
  - confirms the base merged exactly there;
  - proves the dependent across the releases;
  - requires GitHub's preview on live main to equal the prediction.

## Decision-point inventory

- Hand-off release proof (`matchesReleasePreview`): extended. A single release behaves as before, including the remote digest. Several releases are decided only by the local chain proof.
- Landing credit across releases: extended to walk several releases until the base that holds this PR's evidence. The receipt's wire shape is unchanged.
- Startup re-proof of a carried receipt: re-walks the chain from the exact commits and never trusts the receipt.
- `stackMergedProof`: new bridge branch, entered only when the merge is not confirmed at live main.
- Landing credit for a bridged stacked landing: refused (`stacked-landing-release-bridged`), so the ordinary full main check decides. Its tree was proven, never tested.

## 1. Over-block

None added. Every case that earned credit before still earns it by the same path: one release, exact trees.

## 2. Under-block

A credit across several releases rests on four checks:
- every commit between the tested base and live main is a certified release;
- each release's own change matches its certificate;
- the car's change on live main equals their combination, path by path, with continuity required on every shared path.

A non-release commit, a merge commit, an unreadable commit, a broken path continuity, more than 12 steps or any mismatch refuses. Real-Git tests show a car that edits package.json, and a car that writes a path a release consumes, both refused. A car that only adds its own release-note fragment is credited, and its fragment is kept.

## 3. Level-of-abstraction fit

One shared pure module holds the rule. The service calls it at the existing points and adds no new decision site, apart from the stacked bridge in the function that already owns that proof.

## 4. Signal vs authority compliance

The proof extends which passes count. It grants no merge authority. The watcher's own checks and GitHub's ruleset still decide the merge.

## 4b. Judgment-point check (Judgment Within Floors standard)

Deterministic: exact SHAs, trees and digests, with a fixed 12-step bound.

## 5. Interactions

- A chain proof reads each release's trees in the same scratch clone, under the same bounds as the single proof.
- The stacked bridge adds one `mergedPr` read at the landing commit.
- A bridged stacked landing always gets a full main check. That costs one main run after such a landing, which is still less than the dependent's discarded run plus its rerun.
- Scaling's scheduler change (trainb) merges cleanly with this one. Its peer stale-retire keeps a peer run across exactly one release, and will be aligned to this walk later. Until then it fails closed by retiring the run.

## 6. External surfaces

No new route, credential, storage format or network call beyond the existing GitHub reads.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

New audit fields only: `releases` on the existing proof events, `stacked-start-release-bridge`, and the reason `stacked-landing-release-bridged`.

## 7. Multi-machine posture (Cross-Machine Coherence)

Verifier change, paired install. releaseChain.ts, releaseLocalProof.ts, releaseDelta.ts and LocalVerifyService.ts are in the hashed verifier import graph. Install on the Studio first, then the peers.

## 8. Rollback cost

Revert the commit with a paired install. No state or config to undo. A receipt written under this change keeps the existing shape.

## Migration parity

No agent-installed file, config default, template or hook changes.

## Unverified, stated plainly

The 12-step bound is above any gap seen so far, but untested in production. The stacked bridge and the service paths are covered by unit tests with fakes; only the proof itself ran on real Git.

## Seen before

- **Searched:** upgrades/side-effects for release proof, release-carried credit, stale preview and stacked start reviews.
- **Found:** 2026-12-18 (release-local-proof-credit), 2026-12-18 (release-proof-full-listing) and 2026-12-11 (local-verify-stacked-start).
- **Differs:** Those made one release provable and let a dependent start on its base. This one makes any number of certified releases provable with the same rule, and lets a stacked dependent cross the release that follows its base's landing.

## Second-pass review

**Reviewer:** Scaling the Test Line, 18 December 2026.
- Hold a5825536 on chain1: the release parent read used `rev-list`, which the production scope refuses. It was fixed in chain2 with the scoped `log` read, and the real-Git test now runs under the production source-tree scope.
- CONCUR e555edd9 on chain2 2ddc1bb5 (diff ca4ee73c): the exact log command through the installed runner returned the right sole parent, the strict single-parent comparison is intact, and the walk stops on non-releases and at the 12-step bound.
