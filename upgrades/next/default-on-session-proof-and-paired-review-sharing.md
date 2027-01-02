# Cross-machine messages check the receiving session and paired computers share review status by default

## What Changed

Named cross-machine messages now require signed proof of the receiving session by default and fail visibly before relay if proof cannot be obtained within five seconds. Paired computers of one agent now share scrubbed advisory review records by default. Existing explicit off choices stay off, explicit preview (enabled: true and dryRun: true) stays in preview without copying, and an existing one-key { dryRun: true } block upgrades to live sharing on update.

## What to Tell Your User

If your agent runs on more than one paired computer, named messages between its computers now verify the exact receiving session automatically, and paired computers share the status of existing reviews automatically. You do not need to change settings unless one paired computer is still on an older version or you want to keep either setting off or in preview.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before the change, seven planned checks fail on their assertions: fresh install and update do not turn on session-generation proof while keeping explicit off; a cross-machine send to a paired peer does not carry sessionGenerationRequired and sessionId; a send without session proof does not return a visible 502 failure that leaves no copy on the peer; the feature ladder does not mark recipient proof as shipped before a local setting is saved; fresh install and update do not enable review sharing while preserving saved off and preview choices; default store selection does not emit and serve a paired review as remote-advisory; and update migration does not upgrade only the former one-key dryRun preview idempotently. The unit checks exercise fresh-agent defaults, migration defaults, explicit off and preview preservation, one-key dryRun upgrade idempotency, _instar_noMigrate exclusion, and ladder rung derivation with an empty config. The cross-machine HTTP check starts two AgentServer instances with invented machine identities and verifies signed delivery carrying sessionId and visible 502 failure with no peer copy when proof is absent. The review HTTP check verifies default store selection, peer emission gating, and GET /class-reviews/:key returning remote-advisory through a synthetic remote reader (read path only).
