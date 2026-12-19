# Stopping Repeated Verification Requests

**Change class:** correction — corrects: observed: the tenth refusal of an ordinary verification request raised a warning while automatic requests continued every ten minutes — surface: Local Verify scheduling

## What this is

After ten attempts to request a fresh check for a dependent change, the verifier stops asking automatically and alerts the operator.

## What changes

The coordinator saves the attempt before sending the request. A failed save blocks dispatch. A failed settlement write leaves the request visible. Check the queue and latest result before retrying manually.

## Why it matters

An interrupted request can use one of the ten attempts. The limit belongs to a retained request for the same change and revision.

## How to undo it

Use the direct verification request after checking whether the last attempt succeeded. To restore the previous automatic behavior, drain verification and roll back the verifier on all machines together. The previous version can retry indefinitely.

## Seen before

- **Searched:** The ordered verification review and the local-verify-shard-ceilings review in upgrades/side-effects.
- **Found:** The 2026-12-18 local-verify-shard-ceilings review covers capacity within a run. The 2026-12-19 ordered verification review covers queue placement and fallback.
- **Differs:** After ten attempts to request a fresh check for a dependent change, the verifier stops asking automatically and alerts the operator.

## What to decide

Existing saved requests retain their counts. No new setting is needed.
