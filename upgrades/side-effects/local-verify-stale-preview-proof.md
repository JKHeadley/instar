# Side-effects review: prove a stale merge preview for a stacked pass against current main

**Date:** 2026-12-12

**Author:** Echo, Increasing Throughput (Opus builder for Chief 9cdf6e2d, staged and disabled for the 13 Dec 18:00 PT review)

**Class:** verifier merge-proof capability (off by default)

**Spec:** `docs/specs/local-verify-stale-preview-proof.md` (draft; `/spec-converge` and an approver stamp are still owed).

**Change class:** `Change class: capability — ladder: not applicable: an opt-in live setting with no default written, absent or anything but true keeps today's stale-preview wait and ten-read fallback exactly, so the switched-off set is unchanged`

## ELI16

After a pull request that another one is stacked on lands, GitHub can keep an old merge preview for half an hour. The verifier then waits ten checks and re-runs the whole suite, often getting the same answer. With the new setting on, when the old preview's only fault is pointing at the old main, the verifier does the merge itself in a private scratch copy: current main first, the unchanged pull request second. It counts the held pass only if that merge is clean and produces exactly the tested files and exactly the files GitHub previews, and only if the first pull request landed directly on the main the second was tested against. Otherwise nothing changes.

## What changed

- `src/localVerify/stalePreviewProof.ts` (new): `decideStalePreview` and `decideIndependentMerge` (pure) and `computeIndependentMerge` (the isolated Git calculation, through `SafeGitExecutor` with the local-verify clone carve-out, scratch under the verify root, read-only alternates to the verifier's own complete clone, a fetch of the two exact commits only when missing, scratch removed afterwards).
- `LocalVerifyService`: new optional seam `independentMergeTree`; new live switch `setStalePreviewProofEnabled` (on only by a real `true`); `stackMergedProof` tries the exception only when the preview is stale; mutable pins (dependent head, main, hold, lease, health, signed peer evidence, the switch) are read again after the calculation; the proven candidate carries `stalePreview` evidence (stale and fresh kept apart); `prepareStackedMergeCandidate` re-proves a remembered decision for the same head or stays strict; `stalePreviewInfo()` counters; new audit events.
- `localVerifyWiring.ts`: the seam bound to `computeIndependentMerge` on the agent's verify root; the switch wired in `wireLocalVerifySwitches` (already called by `server.ts`, which is unchanged); the config block documents `stalePreviewProof`.
- `localVerifyRoutes.ts`: `GET /local-verify` → `stacked.stalePreview`.
- Awareness entry, spec, plain-language overview, release note, tests.

## Over-block

None added. Every refusal of the exception is today's behaviour (the bounded wait, then an ordinary verify). A conflict or different tree in the independent merge ends the stack one to nine reads earlier than the tenth-read fallback would; that run was owed anyway and is the correct result for a conflicting change.

## Under-block

The exception could promote a pass GitHub would not merge only if Git's ort merge here and GitHub's merge disagree on the same two commits and merge base. That is bounded three ways: the computed tree must equal GitHub's own preview tree (computed by GitHub on the old main) AND the tested tree; the verifier's tested tree came from the same `merge-tree --write-tree` call with the same fixed config; and the final merge still goes through safe-merge's exact-base guard pinned to live main and the landed-tree credit check, which gives no credit if the landed tree differs. Between the final read and the merge the same window as the existing stacked hand-off remains.

## Level of abstraction

The decision and the Git calculation live in one module with a seam; the service keeps the single promotion path (`complete()` once, one hand-off). No new route, no change to safe-merge, the merge watcher, branch rules or the push hooks.

## Signal versus authority

The stale preview is a signal; it authorizes nothing on its own. The authority is the conjunction of the existing exact stack proof and an independent calculation on exact live main that must match both trees. Merge authority stays with the watcher, independent review, code owners and safe-merge.

## Interactions

- Status projection, the landing credit path and the stacked-candidate map are reached only through the existing promotion path, so they are unchanged.
- The calculation runs under the merge hold the stacked proof already takes; other greens wait for it at most 120 s.
- The verifier's own run clone (`repo.git`) is only read through alternates; a run that replaces it during a calculation makes Git fail, which refuses (no proof).
- Leftover reapers do not touch `stale-preview/` (they sweep `runs/` and `<tmp>/lv-…`); this feature removes only its own `sp-<16 hex>.git` folders.

## External surfaces

`GET /local-verify` gains `stacked.stalePreview`. New audit events: `stacked-start-stale-preview-refused`, `-differs`, `-checked`, `-fallback`; `stacked-start-proven` and `merge-handoff-stacked-tree-accepted` gain `stalePreview`. One outbound read: a Git fetch from the repository's public GitHub URL, only when the verifier's own clone lacks a commit.

## Multi-machine posture

Coordinator only; per-machine live setting; scratch under that machine's verify root. Peers are unaffected (their signed results are checked as before, and again after the calculation).

## Rollback cost

Set the switch to anything but `true` (read live, no restart), or revert the commit. No state file format changes; remembered proofs are memory only.

## Safety limits

120 s per calculation, 90 s fetch, 20 s per local step, 64 KiB output per step, one calculation at a time, leftovers removed after 10 min, at most 50 remembered proofs, ten-read fallback unchanged.

## Verification and review

Source type check (`tsc --noEmit -p tsconfig.json`): clean. A type-only check over the five new test files found no errors in them. No tests were run (the brief forbids runtime tests on this machine). Focused tests for the screen: `tests/unit/localVerify/stalePreviewProof.test.ts`, `tests/unit/localVerify/stalePreviewStacked.test.ts`, `tests/integration/local-verify-stale-preview-route.test.ts`, `tests/e2e/local-verify-stale-preview-lifecycle.test.ts`, with neighbours `tests/unit/localVerify/stackedStart.test.ts`, `tests/integration/local-verify-stacked-start.test.ts`, `tests/unit/awareness-entry-registry.test.ts`.

## Seen before

Searched: stale preview wait local verify | preview stale ten-read fallback (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-12 the Chief's ruling log records #4659's stacked route: provisional at 21:44:04, then its preview went stale at 21:44:10 and the run waited; 2026-11-30 open PR #4142 (peer offers admit on a stale-but-admitting load reading)
Differs: those waited or re-admitted on a stale preview; this change, when its live setting is on, proves the stale preview against the exact tree instead of waiting, and with the setting absent keeps today's wait and ten-read fallback.

## Second-pass review

**Reviewer:** One Decision Card independently reviewed the source at tree f49205cda8eeacd8aed34ec7e19ba2a0cafaaf2e and concurred with no blockers.

Review 9761a91b-3fbe-447f-93e6-b004fd5c03b4 confirmed that only the first parent may be stale. The pinned parent must have landed directly. The fresh isolated merge, preview and tested trees must agree. The service checks the pins again and refuses proof if it cannot read main.

The reviewer flagged the time spent holding the merge line and the cost of fetching full history. The specification describes both risks. The runtime checks listed above still need to run before landing. This review covers source only.
