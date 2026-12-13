---
title: Local Verify stale merge preview proof
---

When a stacked pass waits because GitHub's merge preview still names the old main, `monitoring.localVerify.stalePreviewProof: true` on the coordinator lets Local Verify compute the merge of exact live main and the unchanged dependent in an isolated scratch repository; it promotes only when the parent landed directly on the pinned main and the result equals both the tested tree and the preview tree. Off (the default) keeps the ten-read wait. `GET /local-verify` shows `stacked.stalePreview` (switch, decisions, reasons); `stacked-start-stale-preview-*` lines in `logs/local-verify.jsonl` measure runs saved.
