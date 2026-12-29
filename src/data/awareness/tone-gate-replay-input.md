---
title: Tone gate replay input
---
Development agents keep screened prompt sections in the local decision log under `_contentFull.replayParts`. Only call a replay exact when `assessToneGateReplayEligibility` verifies both fingerprints. A copy can outlast a deleted message until the regular cleanup, normally 14 days. Set `toneGate.replayInput.enabled` to false to stop new captures. Other agents always leave capture off.
The same switch covers three more checks: stuck commands (`watchdog-stuck-judge`), conversation intent (`topic-intent-extract`) and attribution (`attribution-judge`). Their rows hold the masked input and the whole masked answer under `_contentFull.judged`, on this machine only, for 14 days by default. Grade only rows with `captureVersion: judged-input-v1`; `capture-failed` and `capture-oversize` mean that the text is missing.
