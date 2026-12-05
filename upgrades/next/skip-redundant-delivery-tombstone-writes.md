<!-- bump: patch -->

## What Changed

The server reuses confirmed copies of unchanged delivery tombstones. It still checks the files when starting or when the pending-inject directory changes unexpectedly, and retries failed writes. The downgrade fence still protects outstanding delivery records.

## What to Tell Your User

On busy installations, message delivery puts less repeated write load on the server. The delivery and rollback rules stay the same.

## Summary of New Capabilities

No new capabilities. The server skips redundant delivery-tombstone writes.
