# Prove a stale merge preview for a stacked pass against current main (off by default)

<!-- internal-only -->

## What Changed

A stacked Local Verify pass is promoted only when GitHub's merge preview for the dependent names live main as its first parent. GitHub can keep an old preview for over half an hour after the parent lands, and the verifier then falls back to a full repeat run at the tenth read. A new live setting, `monitoring.localVerify.stalePreviewProof` (off unless `true`), lets the coordinator check such a preview itself: when the preview's only defect is its first parent (exactly the pinned pre-landing main), the parent PR landed directly on that main at its pinned head with its verified tree, and an isolated, read-only Git merge of exact live main and the unchanged dependent head (Git's own merge base) yields both the tested tree and the preview tree, the held pass is promoted once and handed to the merge line pinned to live main. A conflict or different tree falls back to an ordinary verify; any missing evidence keeps today's wait and ten-read fallback. `GET /local-verify` reports `stacked.stalePreview`, and `stacked-start-stale-preview-*` audit lines measure the repeat runs saved or still owed.

## What to Tell Your User

Nothing changes unless the setting is turned on. With it on, a pull request tested on top of another can count its pass as soon as the first one lands, instead of waiting for GitHub's preview to catch up and then running the whole test suite again.

## Summary of New Capabilities

| Capability | How to Use |
|---|---|
| Stale merge preview proof for stacked passes | `monitoring.localVerify.stalePreviewProof: true` on the coordinator; read `GET /local-verify` → `stacked.stalePreview` |

## Evidence

Tier-1 tests use real Git fixtures reproducing #4656 (squash and merge landings), #4659's two-commit dependent, the conflicting Group 6s example, a criss-cross history, missing objects and shallow histories, and drive the service through promotion, refusals, races on every pin, duplicate ticks, restart and the tenth read. Tier-2 drives the route; Tier-3 builds the service through the production wiring and promotes a restored provisional pass through the real Git calculation.
