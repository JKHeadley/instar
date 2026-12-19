## What Changed

A correction inside the existing local release proof (`src/localVerify/releaseLocalProof.ts`, `src/localVerify/stalePreviewProof.ts`, `src/localVerify/releaseDelta.ts`).

**Whole tree listings.** The proof reads a tree listing (`ls-tree -z`) under its own bound, `RELEASE_PROOF_LIMITS.treeListingChars` = 4 Mi characters (about 62,700 entries). Every other scratch Git step, and stderr, keeps the 64 Ki bound. Before this, the 182,433-character `upgrades/` listing was cut at 64 Ki, so the proof could never credit a pass that crossed a release.

**A cut listing is refused.** The collector latches overflow before it cuts, and the reader refuses an overflowed answer whatever the exit status, and any non-empty answer without its final NUL.

**The reason is kept.** The first reason the proof gave none reaches the result and the log row (`gitDetail`). The answer is unchanged: an incomplete or unparsable listing still gives no proof.

No route, config or migration. This is a verifier change: it is installed on the Studio first and then on the peers.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).

## Evidence

Operations replayed tonight's case independently (release 1c4bc780 to 7df30b42, head a61fc1d4) on these exact sources: digest d5cd1e71, credit true; a wrong certificate still gives release-delta-differs; a forced overflow is named. The Mini focused route ran rp2 05ecc4b8 once (rp2m): unit 4/4 files, integration 6/6, end-to-end 2/2, type check rc 0 (receipt scr-rp2m-05ecc4b8).
