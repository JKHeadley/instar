# Pairing Trust Read — Independent Review, Round 2

Reviewer: `/root/spec_review`, independent of the author. The revised draft and ELI16 were read together with the implementation diff for `AgentTrustManager` and the relevant production bootstrap and consumer paths. This is an engineering review, not a claim that the test suite has passed.

related-work-review-sha256: 96f3152bc3d4edec4329863717facd8fd014c7e8531fa52c75c4fbdb869a95b0

## Design verdict

**Concur with the reduced design.** Removing the historical catalog removes round 1's unprovided memory transport and retention problems. The new scope is a narrow correction of a demonstrated destructive read fallback, with actionable existing invite guidance. It adds no persistent store, grant, migration, synchronization switch or alternative approval engine. Tier 1 is reasonable for this reversible correction. Independent side-effects and lifecycle review still apply because the behavior is user-facing and authority-adjacent.

The draft correctly distinguishes a proven software reproducer from an unproven historical cause. Valid-pair restart is a required regression control, not a claim that the old user records have been recovered. Missing authentic records still require the existing owner-approved pairing flow. Default omission of local authority from backups must not be described as proof of accidental record loss. Wren's separate first-approver limitation is explicitly not claimed as repaired.

## Implementation finding requiring correction

**R2-D1 — Clean up heartbeat on trust initialization failure (DESIGN, open at this read).** `ThreadlineBootstrap.ts` starts `discovery.startPresenceHeartbeat()` before it constructs `AgentTrustManager`. The new constructor failure exits bootstrap before its returned `shutdown()` cleanup is available. The discovery timer therefore continues its known-peer probes and liveness bookkeeping after Threadline failed to initialize. This is a consequence of making the constructor fail honestly, not unrelated cleanup work. Stop the heartbeat before rethrowing the trust-construction error, or validate trust before starting that heartbeat. Include a production-path failure assertion that the heartbeat cleanup runs. This does not require a new subsystem or broad bootstrap refactor.

## Quarantine and structural checks

The central accessor guards every existing use of the authoritative profile map. `profileData` is used only for initialization, validated replacement and the missing-file distinction. A failed reload retains but does not serve the old map; future manager reads and mutations throw, and pending save flushes return without overwriting the damaged input. Successful validation clears the error. Missing-file reload after established records is correctly refused, while genuine first-run absence remains normal. The source-level shapes checked are required structural fields; optional newer pairing fields remain compatible. No age threshold, peer cap or semantic judgment filter has been introduced.

Existing encrypted-to-pinned and credential-share consumers have explicit fail-closed trust-lookup-error paths. Keep regression coverage for those boundaries and for a failed reload followed by grant and pairing mutation; a passing parser test alone would not establish the authority behavior. Mutable profile references issued before quarantine are not new authority: they cannot be consumed through the guarded manager, and validated reload replaces the map. Avoid claiming that this change freezes arbitrary references held by outside callers.

## Constitutional assessment

Existing articles cover the corrected failure. **Verify the State, Not Its Symbol** and **Never Silently Cut the Data a Decision Depends On** require unavailable records to remain unavailable rather than becoming an empty map. **Know Your Principal** forbids recreating a verified peer from a conversation name. **Observability** requires the explicit degradation without file contents. **Security Must Leave a Way Forward**, **Mobile-Complete Operator Actions** and **Operator-Surface Quality** support concise guidance to the existing invitation and owner approval. **Bug-Fix Evidence Bar** and **Side-Effects Review Gate** require the original failure, repaired result and independent review before the claim. The reduced change adds no second state source or new cross-machine memory posture; existing live result replication remains unchanged.

**No constitutional amendment is warranted.** This is implementation of existing obligations, not a missing constitutional rule. The discarded catalog is a rejected design, not an unfinished feature shipped under a deferral.

## Simplest robust route and limits

Keep the strict reader, central quarantine, explicit failure report and additive empty-status instruction. Reuse the existing invite engine and approval handlers. Do not add recovery catalogs, generic permission restoration or a new periodic monitor. Fixed-limits: none added. The only design-blocking implementation concern at this read is R2-D1; once its minimal cleanup and lifecycle evidence are present, this review concurs with proceeding to the normal test and merge gates.
