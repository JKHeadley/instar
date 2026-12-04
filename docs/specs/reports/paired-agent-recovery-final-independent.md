# Pairing Record Integrity — Independent Final Consumer Review

Reviewer: `/root/spec_review`, separate from the implementation author and the other code reviewer. Reviewed the reduced spec, ELI16, runtime diff, shared empty-status text, awareness and release note, new unit/integration/lifecycle fixtures, and side-effects artifact. This review records source-based consumer behavior; execution results belong to the validation addendum. No code was edited by this reviewer.

## Closed findings

- **R2-D1, bootstrap cleanup:** `ThreadlineBootstrap` now catches trust-manager construction failure, stops the already-started discovery heartbeat and rethrows. It has not yet constructed the relay client, inbound gate or invite engine. The lifecycle fixture observes the real heartbeat implementation's returned stop function on failed initialization. The earlier description of a leaked self-presence refresh was too broad: the heartbeat actually polls known peers and performs discovery liveness bookkeeping.
- **Missing-file restart boundary:** An established manager or surviving trust audit prevents ENOENT from being treated as pristine state. This conservatively retains the difference between missing known authority and a store with no surviving evidence. If both profile and audit are absent, the response correctly says no records were found; it does not assert the agent never paired.
- **Retained profile helper:** `isCredentialShareAllowedForProfile` explicitly checks quarantine, so a previously returned profile object cannot authorize credentials through that manager helper. The new regression covers that object as well as attempting a new pairing while quarantined. Arbitrary external references are not frozen, and the side-effects artifact states that limit.

## Consumer analysis

**Relay inbound:** The regular async message listener catches errors from the guarded manager before it emits `gate-passed`, and reports the failure. The unknown-sender observer/legacy path calls guarded `recordMessageReceivedByFingerprint` before its emit; a quarantine exception propagates to the enclosing listener catch, so watch/off mode cannot emit an authorized message from an empty substitute. Pair-verification receipt processing catches trust lookup failures and refuses the receipt. Invite-control handlers retain their existing protocol verification and cannot change the quarantined map.

**Credentials:** Both `assertCanShareCredential` and the outbound channel-bound credential check catch trust lookup errors and refuse. There is no new plaintext fallback or inherited grant. The supplied-profile helper now observes the same quarantine.

**Pinned sends:** The encrypt-to-pinned resolver returns its explicit lookup-failed sentinel on a trust exception while enforcing. The client uses the existing fail-closed configuration. Watch/off mode retains its pre-existing configured behavior; this change does not claim to turn those modes into enforcement.

**Pairing status:** HTTP list returns a typed 503 for quarantine and no empty-list guidance. MCP status returns an error. Empty readable lists gain only the existing invitation action. Current pairing results and approval controls remain unchanged. Pool guidance acknowledges unavailable machines rather than treating partial empty reads as complete proof.

## Open code finding at this read

**FCR-1 — Define standing-send refusal on quarantined profile lookup.** `StandingPeerSend.decideStanding` calls `deps.profileOf` without catching the new `TrustProfilesUnavailableError`. Its shared admission caller is inside the operations route's catch, which returns 500. More seriously, `standingRelaySendBranch` is called from the Express 4 async relay-send callback before that callback's main try, so a trust exception can become an unhandled rejection instead of an explicit refusal. Catch the typed trust error at the shared profile lookup and return a stable refusal, without consuming an admission or sending. Do not fall through to ordinary dispatch or another transport. Tests should cover both admission and dispatch with an already-quarantined manager and verify zero send calls. This is a consequence of the newly honest error path and blocks concurrence until corrected.

## Side-effects and constitution

The artifact substantively assesses over-blocking, under-blocking, structural validation versus semantic authority, startup lifetime, dirty timer writes, current read surfaces, multi-machine state, operator actions and rollback. Its under-blocking limits are honest: JSON shape is not proof of authentic grants, external disk changes require the existing reload contract, and erased pairings are not reconstructed.

The constitutional findings are applications of existing **Verify the State, Not Its Symbol**, **Know Your Principal**, **Never Silently Cut the Data a Decision Depends On**, **Observability**, **Security Must Leave a Way Forward**, **Bug-Fix Evidence Bar** and **Side-Effects Review Gate**. Existing mobile and multi-machine obligations remain constraints, without adding a new memory store or relaxing its approval. There is no demonstrated missing constitutional article. **Concur with no constitutional amendment.** No ordinary engineering approval from the operator is needed.

The simplest robust route is the strict reader, central quarantine, explicit degradation, startup cleanup and one shared empty-state instruction. The discarded historical catalog remains rejected, not partially shipped. No arbitrary behavioral limit is added. The runtime change is reversible; independent review remains required despite the Tier-1 scope.

## Verdict

Concur with the design and side-effects reasoning, **subject to resolving FCR-1 and completing the required verification gates**. This is not yet an unconditional ship attestation.

## Resolution and final concurrence

FCR-1 is closed in the reviewed source. `decideStanding` now catches only `TrustProfilesUnavailableError` from the profile lookup and returns `trust-profiles-unavailable`. Both admission and dispatch use that decision, so the relay route receives an explicit refusal instead of an escaped rejection. The new shared-branch regression first creates an admission, quarantines the lookup, exercises both branches and asserts unchanged admission count and zero sends. The recorded `quarantine-consumers.log` reports 67 passing tests across the trust-read and standing-send files; this reviewer inspected that log rather than claiming to have executed it.

The final read also confirms explicit quarantine checking in the supplied-profile credential helper and a regression with a retained verified object. Bootstrap cleanup has the production-path lifecycle assertion described above. The side-effects artifact's stated limits remain accurate.

Current spec body digest: `b8f3ca5bfcf3a5da7cbdf409046d9f9c11a306d99017e32e0c68bf7a3ff601aa`. Reviewed runtime/awareness content digest (ordered path, NUL, bytes, NUL): `f3757a4126c3db582e0ddc1b5655730fd05a11b0c0215545bfa603a25fda2420`. The paths are AgentTrustManager, StandingPeerSend, ThreadlineBootstrap, ThreadlineMCPServer, pairingStatus, server/routes and awareness/pairing-records-unreadable.

**Concur with the review.** No unresolved design or code concern remains in this reviewed correction. No constitutional amendment is needed. This concurrence supports proceeding through the normal complete verification and merge gates; it does not certify a full-suite result, actual deployment, restored erased pairings or the historical cause of the production report.


## Published Head and Subsequent Verification Evidence

The published pull-request head is `6b9de03dfca36be7b08585d429ae620b10e7a0b5`. Independent final packet review was performed by reviewer session `/root/pairing_exact_tree_review`; trust-source adjudication was performed by `/root/pairing_external_security_adjudication`. Their exact-tree reports are separate review records, not assertions that this earlier consumer reviewer executed those tests.

The final runtime/test tree `4ea937d7909ce195ded5ae411978129d5b01df4f` passed all 15 focused whole files: 405 tests, comprising 362 unit, 28 integration and 15 lifecycle tests, in six exit-zero Mini batches. The final published packet changed documentation, review traces and the generated hook decision record; runtime and test inputs were unchanged from that tested tree. Booked Studio TypeScript no-emit checking and normal publishing checks subsequently passed.

The canonical full verification on published head `6b9de03dfca36be7b08585d429ae620b10e7a0b5` failed with two integration failures; its unit lane stopped early and is incomplete. Its lifecycle lane reported 4540 passes and zero failures. That partial red run remains blocking and must not be described as full green.

Independent reviewer `/root/pairing_exact_tree_review` reviewed the two integration-fixture corrections at exact staged tree `ba371b295783441ae20003691445b0fa906dd390`. Both whole files then passed on the Mini: `tests/integration/telegram-origin-worker-recovery.test.ts` and `tests/integration/threadline/pair-mcp-tool.test.ts`, 11 passes, zero failures, exit zero, 22.55 seconds. The receipt binds transport head `8ce3b5e60d5cd9befd97ed8d74eb5af8d3e63872` to that staged tree. These corrections remain unpublished at this read; a complete exact-new-head verification run is still required after publication. No deployment or historical pairing restoration is established.
