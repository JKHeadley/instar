---
title: Tone gate replay input
---
Development agents keep screened prompt sections in the local decision log under `_contentFull.replayParts`. Only call a replay exact when `assessToneGateReplayEligibility` verifies both fingerprints. A copy can outlast a deleted message until the regular cleanup, normally 14 days. Set `toneGate.replayInput.enabled` to false to stop new captures. Other agents always leave capture off.
