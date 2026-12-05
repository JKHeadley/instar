# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The feedback drain status no longer reports a live consumer promotion as revoked. `consumerPromotion.revoked` is now true only when a revoke has actually been recorded. The authoritative live check was already right; only this status field was wrong.

## What to Tell Your User

The feedback status page showed your approval as both live and withdrawn at the same time. It was live; the page just read one field the wrong way. It now shows the approval correctly.

## Summary of New Capabilities

None. This is a display correction.

## Evidence

tests/integration/feedback-consumer-promotion-proposal.test.ts checks `drain/status` after a promote (live, not revoked) and after a revoke (revoked).
