# Pairing Record Integrity — Independent Code Review

Reviewer: `/root/pairing_investigation`, independent of the implementation author. Reviewed the current source diff, final reduced spec, awareness entry, three new test files and `upgrades/side-effects/paired-agent-recovery.md`. This review covers the strict reader/quarantine and status guidance, not the discarded historical catalog.

## Findings

**CR-1 — Public supplied-profile helper bypasses the central accessor (narrow concern).** `AgentTrustManager.isCredentialShareAllowedForProfile(profile)` evaluates its supplied object without checking quarantine. A profile retained before a failed reload therefore still returns true through this public manager helper. Current production callers acquire the profile through guarded methods first, so this review found no live dispatch bypass. The claim that *every manager read* is unavailable is nevertheless too broad until the helper checks quarantine, or its pure-supplied-object contract is explicitly excluded. The simplest correction is the same quarantine assertion at the helper entry and a retained-profile regression test. Arbitrary references held outside the manager are not frozen by this patch and must not be claimed to be.

**Accepted boundary — pending SAS and audit inspection are separate stores.** `getPendingPairing()` reads the ephemeral pending store; audit inspection reads the audit file. Neither produces a current trust grant. Their continued availability does not authorize a peer while the authoritative profile map is quarantined. Keep the public claim about trust authority rather than all bytes the manager can inspect.

No additional code-blocking issue was identified in the reviewed mutation paths. All existing authoritative map reads and mutation entry points traverse the guarded accessor; the private profile-data field is confined to initialization, validated reload and missing-file evidence. Dirty timer flushes return before serializing quarantined state, then clear their dirty bit. Successful reload replaces the old map, so subsequent saves do not resurrect its pending changes. Bootstrap now releases the real discovery heartbeat before rethrowing trust-construction failure; at that point no relay client or invite engine has been started.

## Verification evidence

Independently ran:

`node node_modules/vitest/vitest.mjs run tests/unit/threadline/trust-profile-read-failure.test.ts`

Result: **11 tests passed, exit 0**. These include malformed JSON/map shape, directory-as-unreadable file, first-run ENOENT, established-file disappearance, audit evidence across restart, quarantine after reload, repair/reload and an already-scheduled dirty timer. File bytes are checked unchanged. The runner reported its standard dry-run admission observation; this review does not claim a full-suite result.

Read the HTTP/MCP integration fixture: it uses real manager and real server/client transports and distinguishes empty guidance from unavailable authority. Read the lifecycle fixture: it completes the actual invite protocol over a local relay, restarts the sender, checks the same pin/verification, and observes heartbeat cleanup on corrupt bootstrap. The integration fixture's synthetic fingerprint is adequate for status transport but is not cryptographic identity proof; the real lifecycle protocol supplies that stronger regression control. The author must record the final execution results and full-suite evidence separately.

The required-field checks retain optional legacy pairing fields, including the existing backfill behavior. They validate structural usability, not the authenticity of shape-valid permission data; on-disk file ownership and existing pairing/pin policies retain that responsibility. A failed trust reload is required to be noticed through the manager; external disk replacement without reload remains the existing single-writer boundary. These limitations are stated in the side-effects artifact.

## Constitutional findings and assessment

Concur that **no constitutional amendment is needed**. The confirmed bug violates already-existing **Verify the State, Not Its Symbol** and **Never Silently Cut the Data a Decision Depends On**: unreadable authority must not become an empty trusted fact. **Observability** requires the descriptive degradation without quoting file contents. **Know Your Principal** prevents inventing a verified connection from conversation names. **Security Must Leave a Way Forward** supports the additive existing-invite guidance while preserving owner approval. **Mobile-Complete Operator Actions**, **Operator-Surface Quality** and **Cross-Machine Coherence** remain constraints on existing approval and replicated-result paths; this patch adds no new surface or memory transport. **Bug-Fix Evidence Bar** and **Side-Effects Review Gate** require the concrete before/after reproducer, independent review and truthful release claim.

The actual correction prevents a demonstrated destructive reset and gives genuinely empty status an existing next action. It does **not** recover erased historical pairings, prove that a rebuild caused the reported loss, repair Wren's separate first-approver bootstrap, or make ordinary sends bypass approval. Merged #4196 remains the separate verified-peer-send implementation; #4198 remains the separate relay-interruption approval-persistence work. A final message must preserve those distinctions.

## Simplest robust route and verdict

Keep strict parsing, one central quarantine boundary, explicit degradation, startup timer cleanup and shared empty guidance. Do not add backup restoration, recovery catalogs or another approval mechanism. The side-effects artifact substantively addresses over/under-blocking, authority, existing consumers, multi-machine limits and rollback. **Concur with this reduced design, subject to closing or explicitly narrowing CR-1 and the normal full verification gates.** No constitutional file change or ordinary operator engineering approval is warranted.
