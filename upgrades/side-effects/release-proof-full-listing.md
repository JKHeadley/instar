# Side-Effects Review — the release proof reads whole tree listings (own 4 Mi bound, overflow refused, reason logged)

**Version / slug:** `release-proof-full-listing`
**Date:** `2026-12-18`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Scaling the Test Line (non-author)`

**Change class:** correction — corrects: observed: on 18 Dec 2026 #4759's pass (17m42s on the M5) was discarded at 19:26:46 PT with merge-handoff-release-proof reason git-delta-unavailable and gitDetail null, because the scratch Git runner cut the 182,433-character upgrades/ tree listing at 65,536 characters, so the local release proof could never credit a pass across a release — surface: Local Verify release proof (scratch tree listing and its diagnostics)

## Summary of the change

1. `RELEASE_PROOF_LIMITS.treeListingChars` = 4 Mi characters bounds the tree listing (`ls-tree -z`) in the release proof. Every other scratch Git step, and stderr, keeps `STALE_PREVIEW_LIMITS.maxOutputChars` (64 Ki).
2. The collector in `stalePreviewProof.ts` latches overflow before it cuts and kills, and returns it. The reader in `releaseLocalProof.ts` refuses an overflowed answer whatever the exit status, and a non-empty answer without its final NUL.
3. The first reason reaches the result and the log row (`gitDetail`); `releaseDelta.ts` passes its own reason to an optional sink.

Tests: `tests/unit/localVerify/releaseLocalProof.test.ts` covers the #4759 shape over 64 Ki on real Git with credit true; the collector exactly at its bound and one character over; the reader on overflow with exit 0, a cut without its final NUL, a failed exit, a timeout and an unparsable record. `tests/unit/localVerify/releaseDelta.test.ts` covers the reason sink.

## Decision-point inventory

One decision point changes input, not rule: whether a release crossing is credited. The listing it reads is now complete or refused. No other decision changes.

## 1. Over-block

Reduced: a pass that crosses a release is credited when the release delta matches, instead of always being thrown away.

## 2. Under-block

None added: any incomplete, overflowed or unparsable listing still gives no proof, and a wrong certificate still gives release-delta-differs (Operations' replay).

## 3. Level-of-abstraction fit

Inside the existing release proof and its scratch Git collector; no new module.

## 4. Signal vs authority compliance

No authority added: the proof's rules are unchanged; only the completeness of its input and its diagnostics change.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new judgment point; a fixed bound and fixed refusal rules.

## 5. Interactions

The 64 Ki bound for every other step and for stderr is unchanged. The listing's 4 Mi bound is reached at about 62,700 entries, about 18 months at 106 releases a day; past it, the proof refuses and names the overflow.

## 6. External surfaces

None: no route, config, migration or message.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Not applicable: no operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

A verifier change. All three files are in the hashed verifier import graph (Scaling 62bd75a7: the installed localImportGraph, 99 files, at 7ebf6d92 and 7df30b42; LocalVerifyService, a verifier root, imports stalePreviewProof and releaseLocalProof, and releaseLocalProof imports releaseDelta). It needs the paired installation: the Studio leads and the peers follow (Chief b4933986).

## 8. Rollback cost

Revert the commit and install the revert the same paired way (the Studio first, then the peers). Nothing is stored.

## Class-Closure Declaration

unbounded-self-action: closure n/a, declared in the trace. The collector kills its one git child once, when that child's answer passes the listing bound; nothing retries or repeats, and the proof gives no credit for that answer.

## Migration parity

None needed: no installed file, config or hook changes.

## Unverified, stated plainly

The 4 Mi bound is sized from the current listing (2,728 entries, 182,433 characters) and the release rate; it is not tested against a real listing near the bound.

## Seen before

- **Searched:** the Local Verify release-proof and stale-preview records
- **Found:** 2026-12-12 (local-verify-stale-preview-proof), the stale merge preview proof; 2026-12-18 (release-local-proof-credit), a pass keeps its credit when a release lands under it
- **Differs:** this lets the proof read a release folder listing longer than 64 Ki characters, which it never could

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. HOLD on rp1 (3de67cea, two test assertions), fixed in rp2; CONCUR (89797c9a / 1dfa7027) on 05ecc4b8. Ladder Operations replayed the case independently.
