<!-- bump: patch -->
## What Changed
The model registry's 45-day review is done for 2026-12-09, so `lint-model-registry-freshness` passes again: it had failed every commit since its window ran out that day. Each pinned and frontier model on the claude-code, anthropic-headless and codex-cli doors answered a live one-line prompt on its own door. The gemini-cli door is recorded as unprobed, because no machine has a working Gemini door, and its pin is carried over unchanged. No pin and no frontier flag changed. Only `lastReviewedAt` and the review note in `scripts/model-registry-freshness.manifest.json` change.

## What to Tell Your User
Nothing to do. A routine review of which AI models Instar may use is done, and no model choice changed.

## Summary of New Capabilities
None.

## Evidence
Live probes 2026-12-09 on the M5: `claude -p` 2.1.340 for 11 Claude ids, each answering OK with modelUsage naming the same id; `codex exec` 0.172.0 for gpt-6.2-astra, gpt-6.2-sol and gpt-reserve, all OK. Gemini on the Mini (CLI 0.72.1): four ids exited 41 with no answer (Machine Stewardship, 2026-12-10 01:14Z). The lint passes on this tree.
