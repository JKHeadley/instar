---
title: Web Chat Pending Sends Survive Tab Closure
slug: web-chat-durable-outbox
author: echo
status: approved
approved: true
approved-by: "echo, after six-lens final closure and explicit outside-finding dispositions; no protected paths or unresolved operator decisions; outside opinions were not a clean approval"
tier: 2
parent-principle: "Structure beats Willpower"
card: wc_9da6a822b3133f76
eli16-overview: docs/specs/web-chat-durable-outbox.eli16.md
review-convergence: "2026-11-23T22:33:42.288Z"
review-iterations: 6
review-completed-at: "2026-11-23T22:33:42.288Z"
review-report: "docs/specs/reports/web-chat-durable-outbox-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 13
cheap-to-change-tags: 0
contested-then-cleared: 0
related-work-review-sha256: dc0da25bc429bc0f30306476879604e0e7966fac61031f5e54eb92fb0f70063f
---

# Web Chat Pending Sends Survive Tab Closure

## Outcome And Scope

A user who presses Send while disconnected can close the tab, reopen the dashboard and have that same pending message sent when this approved browser reconnects. Retain text and selected file bytes before clearing the composer. The connection line says Updating while actual current-page reads catch up. This implements parity rows W3/W6 for the assigned offline-send card: retain unsent text/files across closing the tab and show the complete connection line. Chief directed this card in handoff e478a9bb-ff0b-47ea-9d2f-e1004d267fbb: “Return to the durable web offline-sends card you chose (wc_9da6a822b3133f76). Carry it to a commit and send it to me.” W3 means durable pending sends; W6 means connection recovery status.

This is an encrypted pending-send store, not a received-message/history cache. The separate history-cache privacy decision stays open. No service worker, closed-browser execution, alternate device enrollment, new provider, server message database, retry authority or signing protocol is introduced. Automatic sending requires an open/running dashboard and a fresh, authorized browser identity. Offline delivery is not claimed before server acceptance. Existing message-link source stays in its separate verification custody.

## Grounded Existing Seams

`chats.js` clears the composer before send(), uploads before saveUnfinished(), stores plaintext in sessionStorage, drops beyond 50 and resumes only the opened conversation. `browser-device.js` already persists non-extractable signing keys in IndexedDB; never export or repurpose them. Its signedFetch reads mutable record across an awaited signature and needs an exact captured-identity check. `net-state.js` declares fresh before onBack completes; self-refreshing Chats is skipped by the console's ordinary reconnect refresh.

Existing media start uses `(deviceId, requestId)` and immutable metadata; identical chunk PUT is idempotent, and GET upload status reports completion. Existing MobileChatRequests reserves final sends before effects, rejects changed payload and retains results. Telegram already checks request age before NEW effects when no retained result exists; the App/Slack exact-stop gaps are repaired below, not claimed as existing behavior. These authorities, not an invented client send ledger, decide acceptance. Browser keys represent the approved owner device; current server permissions remain authoritative.

## Local Storage And Cryptography

Add `dashboard/console/chat-outbox.js`. Use a separate origin-local IndexedDB database `instar-chat-outbox`, schema 1, with stores for epochs, scope keys, entries and file parts. Leave the existing `instar-console` device schema/version unchanged; rollback must not break enrollment through a version mismatch. The new store is a client pending-send queue, not another agent/server message store.

Generate a separate non-extractable AES-GCM-256 CryptoKey per signing identity scope and an independent non-extractable HMAC-SHA-256 key for opaque conversation-order index keys (never an enumerable unkeyed destination hash); persist it through structured cloning. Never export a signing key, derive encryption from it or store a bearer/PIN/session credential. Encrypt text, destination/holder/label, filenames, file bytes, upload descriptors and final send JSON. Clear metadata is limited to schema, opaque scope/request identifiers, revision/epoch and part keys needed for lookup. Bind encrypted values to schema, exact scope, message request ID and immutable admission ID through additionalData; bind each part to file/part position. Each encryption/update uses a fresh random 12-byte IV and a 128-bit tag. Do not reuse a nonce for a progress update.

Use typed ciphertext/Blob parts, not base64 file JSON. Release each plaintext file buffer after encryption and keep admission memory bounded by the existing advertised aggregate message-byte limit plus one file buffer. No new lower eligibility cap is introduced. Serial preparation is an initial reversible implementation strategy, not an input-admission rule. Process selected files one at a time; storage parts use the already-advertised media chunk geometry, without reducing eligible file size. The original file digest and immutable metadata are computed before network admission. No asynchronous crypto/File read runs inside an IndexedDB transaction. Prepare ciphertext first, then commit key/epoch checks, entry and parts atomically. Treat CryptoKey cloning, transaction abort, QuotaExceededError, unavailable storage and decryption/integrity failure as actual failures, never successful queue admission.

The key is origin-local encryption, not protection against trusted origin script using it or an operating-system administrator. Request browser persistence where supported; a denial is not fabricated as a grant. Ordinary tab/browser closure must preserve the committed queue in the real profile test. Site-data deletion, profile destruction and platform eviction are not remote backup or guaranteed recoverability. Do not show an unsolicited happy-path warning for hypothetical eviction.

## Composer Admission

Capture one submission attempt before its first await: exact device/machine/host/key identity, current app/sign-in generation, canonical conversation, original Slack holder, text, files and one original message request ID. Mint each file's upload-start ID once here. Do not derive a destination from whichever chat happens to be open later.

Resolve the existing credential-shaped-text choice for the exact captured text BEFORE making any queue entry eligible. Secret Drop/cancel commits nothing drainable; another tab cannot send while that choice is open. For ordinary queued sends, persist encrypted content and file bytes successfully before clearing any composer input, showing Saved/Queued or beginning an upload. Exception: a current explicit online text-only exact stop may take one direct signed attempt if outbox persistence fails, under the captured live identity and fresh current server authorization. Retain its draft until actual acceptance; a lost response is unknown and never creates automatic replay or a Saved claim. A broken pending-content store must not itself prevent current emergency control. If persistence fails, retain the actual draft/tray and show an actionable failure. Guard the in-progress admission so a second click cannot create two operations from the same submission attempt. After commit, clear only the still-matching captured draft/files; a newer draft or tray is not cleared. Submission into one chat never consumes another chat's draft.

Enumerate queued entries asynchronously, not an unbounded synchronous stringify/getAll of file data. There is no silent drop-oldest count, age purge or plaintext fallback. Only decrypt an entry under its matching approved identity scope. Recovered queue items are the user's own pending content; do not read or persist received conversation history to render them.

## Identity, Logout And Deletion

The retained actor is the existing signed browser identity tuple: host, machineId, deviceId and public-key hash. Store no copied grant or claim that local state authorizes network sending. Before reconnect draining, obtain fresh browser status for that key and the current machine, verify active status/capabilities and use current server-corrected time. An elsewhere/replaced/unknown identity is held, never automatically rebound. A definitive revocation uses the existing key-removal rule.

Capture the signing record/key before signature preparation. Revalidate matching identity plus caller liveness/generation after crypto and immediately before invoking fetch. A replacement record must not sign or send an older entry. Check identity after storage, decryption, upload and retry awaits as well. The existing server rechecks device/person/grants; no client verdict bypasses it.

Bind each authenticated console session to its durable epoch once at sign-in/startup; a sibling tab never adopts a newer epoch merely because another Send or route opens. After epoch invalidation it must sign in again before admission. Every queue read/drain and physical-attempt admission requires the entry admission epoch to equal the bound session epoch, plus the exact scope epoch; matching identity alone never revives an old row. Every queue write checks a durable scope/global epoch and entry revision in the same transaction. Updates require an existing row and matching generation; a stale callback cannot recreate a deleted row. Sign-out first stops/aborts the current app's workers, then durably advances the outbox session epoch BEFORE attempting content erasure. The invalidation transaction also marks cleanup-pending, which prevents any fresh session from binding/admitting until cleanup completes. After invalidation commits, a separate atomic deletion removes rows/parts/keys and clears cleanup-pending only if the same epoch is still current. A startup may finish that exact pending cleanup before binding. A stale cleanup transaction cannot erase a newer epoch's admissions; a superseding logout owns its own cleanup. A deletion abort cannot restore the prior session's admission authority. Retain existing browser enrollment. Distinguish failure to invalidate (do not claim sibling sessions stopped; notify visibly and retain retry) from failure to erase (already fenced but cleanup incomplete). A content-free localStorage logout fence/broadcast also invalidates live sibling instances immediately; the durable epoch is the reopen authority, never the broadcast alone. Clear the bearer as today. Do not claim pending content was cleared if storage cleanup failed; report that concrete failure on the sign-out screen.

**An ended sign-in is not a sign-out (December 2026).** The console has no sign-out control of its own, and until now every 401 and nearly every 403 ran the sign-out above and erased what was waiting. The server's reason now decides. A 401, or a 403 with "Invalid auth token", means that the current sign-in is no longer accepted: this tab stops its work, empties the page and asks for the PIN, and the changed fence and the removed bearer lock the other tabs. The encrypted rows, their keys and the durable epoch stay. Any other 403 refuses one read only; it locks nothing and erases nothing. An answer to a request of an earlier sign-in is ignored, also when the next unlock returns the same bearer. After unlocking, saved sends are shown and sent only after a fresh status answer has confirmed the same browser as active. An answer that does not confirm it hides them; a missing answer leaves visible what this sign-in has already shown and sends nothing. The erase procedure above stays in the store for a sign-out control; key removal clears its scope as before.

Every definitive key-removal decision clears that identity's outbox: revocation/Forget, and same-enrollment-machine declined, expired or not-found. The same answer from another machine preserves it. Cleanup checks expected key identity. This clears the identity's outbox and encryption key before removing its signing record. These are two databases: use explicit ordered cleanup, not a false claim of cross-database atomicity. Pass the expected key identity into deletion and recheck it, so a delayed result cannot delete a replacement enrollment. Failure is visible/retryable, not silently ignored. An already dispatch-admitted or uncertain network request cannot be unsent by local sign-out/deletion. Removal of a saved copy never claims server cancellation.

## Durable Upload And Send State

Encrypted entry phases are prepared, uploading, ready, submitted, held and accepted. `submitted` means the request may have begun, not that it was delivered. File descriptors contain the fixed upload-start ID, immutable hash/name/type/size and, when known, upload ID/completion. Retained bytes survive closure before upload completion.

Before interpreting missing chunks, read upload status: completed uploads may have removed chunk rows. Reconcile lost final-chunk acknowledgments through GET status; complete advances, assembling waits, actual conflict/unknown/expiry holds. For each file, repeat the same upload-start request and immutable metadata. Persist its returned upload ID before progressing; a lost response is recovered by that same ID. Resume missing chunks, never change bytes at an index, and observe GET status until complete. An empty received/missing list is not completion. Respect current server limits and Retry-After. An explicit unknown/conflict/expired upload is held with content intact; do not manufacture endlessly fresh upload IDs.

Persist the final exact POST path, frozen Slack holder and serialized JSON before the first final POST. Use the existing signed bytes/contentType path, not reconstruction from current UI data. Every replay uses that same message request ID/body. Do not replace attachment descriptors, strip a field or mint a new message ID after an uncertain attempt. Server idempotency/reservations remain the effect authority.

The server, not the old client-only 23-hour shortcut, decides whether the original request is still valid or has a retained result. Repeating the original identity/body lets it return its result or refuse an expired NEW operation before effects. Freeze the operation request ID, including its embedded time, path and serialized body. Every physical attempt gets a fresh server-corrected signing HEADER timestamp/signature; never refresh the operation ID/time or mutate application bytes automatically. Unknown, conflict, expired or definitely refused entries stay encrypted and visibly held for review; no silent discard. A new user-authored send is distinct from automatic recovery. An ambiguous prior send gets Check conversation as its primary action, never an automatic NEW message operation. A status-0/lost-ack or 202 permits only exact original-ID/body replay under the current server capability and age/result authority; explicit outcome-unknown/payload-conflict/expired/definite-refusal holds without replay. At retry exhaustion a submitted uncertain entry shows Check conversation and the disclosed Resume original request action, which can complete the same original operation but never mints a new message ID. New user-authored sends remain separate and explicit. Outbox network calls use the signing layer's single-physical-attempt API, never Chats.call's internal 401 loop. Upload status GET and upload/chunk/final writes have separate immutable step keys and independent persisted budgets. Exhausted/uncertain PUT attempts never consume the remaining bounded read-only reconciliation budget: after a lost seventh final-chunk acknowledgment, reopen may GET completed status and advance without an eighth PUT. A failed GET consumes its own step budget; it does not reset a write budget. Every target HTTP result, including 401 followed by active status, returns to the persisted attempt ledger before another target attempt. Status reads do not silently reissue a target request. Test repeated 401/active across reopening with no more than seven target attempts until explicit user renewal.

Release pending bytes only after an actual durable server acceptance/result identifies the message, or explicit local removal/sign-out/revocation. A connection error/202 is not acceptance. Failed/unknown messages remain recoverable locally. Preserve existing dispatch/delivery labels: server acceptance is not provider delivery.

Persist exact-stop evidence as matched, unmatched or unknown against the last known advertised set at admission. Unknown (including legacy missing evidence) holds for a current explicit Send; never coerce unknown to unmatched. Persist whether exact-stop membership matched at admission and recheck the current advertised canonical set before EVERY recovered final POST. A match at either admission or recovery holds for a current explicit Send; a server upgrade adding a stop phrase must not turn a saved ordinary entry into automatic emergency control. Exact emergency-stop text is recognized only from the server's existing canonical exact-stop set advertised with support, never a substring or guessed keyword. A fresh online Send may authorize one immediate stop attempt in that live user interaction, bypassing pending conversation ordering so an earlier upload cannot delay emergency control. It must be invoked by the live submission path immediately after successful durable admission, not saved as a background permission. If that immediate path cannot run, or the submission includes files requiring asynchronous preparation, hold it; completing an earlier upload never releases a saved stop. Any interruption, failed/uncertain attempt, offline admission, closure or reload holds it with its text intact and no automatic replay. Show Check conversation and Use text in composer; an explicit current Send is a new user operation, never an automatic ID refresh. Client recovery must not dispatch a never-received saved stop from session A after it sees session B. This is a recovery-admission guarantee, not a new target-bound server stop protocol: an already admitted first HTTP request may be delayed in transit and the existing server still interprets it at receipt. Do not claim local holding can recall that request; session-bound stop authority remains the separate message-actions design. No new stop authority or guessed session binding is introduced.

## Cross-Tab And Reconnect Execution

Use one drain per authenticated console session, independent of page navigation; stop it on sign-out/session disposal. Chats subscribes for local pending presentation but does not own execution. An old tab paused across sign-out cannot acquire a new epoch or start a new logical operation without fresh sign-in.

Automatic recovery REQUIRES an origin-wide Web Lock around each active preparation/network step, including automatic part decryption. Hold one chunk buffer at a time, release it before releasing ownership, and release the lock during server cooldown waits so another conversation can progress. Browser lifecycle releases ownership when a tab closes; do not create an expiring client lease or guess that a paused owner is dead. A waiting tab revalidates epoch, identity, row and attempt admission when it acquires ownership. No-lock browsers retain durable content but do not start automatic recovery: show Automatic recovery needs a browser update, with an explicit Resume original request action for a bounded user-driven fallback. No silent drop, actor substitution or changed IDs. This is a coordination-capability limit, not a content/count/age eligibility quota. Test zero automatic HTTP without Web Locks and safe original-ID explicit fallback.

Manual no-lock fallback still uses the same persisted suboperation IDs, immutable metadata, exact final JSON and epoch/revision CAS. Before a physical step or decrypting its part, commit logical attempt admission against the live row. Duplicate user-driven HTTP may occur, but it repeats the same logical operation and existing server start/chunk/send idempotency must prove one upload identity and one message effect. This proves effect safety, not a fictitious origin-wide physical-memory bound. No new lease, kill action or arbitrary expiry is added.

Conflicting progress never overwrites the winning final JSON. Terminal deletion/epoch change wins over late progress. If a server storage failure makes a suboperation uncertain, hold rather than create a new operation. Use existing backoff/Retry-After and server rate limits; do not raise them. Bound each failed immutable suboperation to the existing upload ceiling of six retries (seven attempts). Each HTTP attempt uses the console's 20-second request deadline, giving 140 seconds of configured client response-wait deadlines across seven attempts. This does not bound server work, actual elapsed time across closure or late timer wakeup, or already-admitted effects; timed-out work can still complete. Honor a finite server Retry-After with one same-ID scheduled continuation; never shorten it or poll while waiting. While running continuously, configured response waits plus scheduled delays are 140 seconds plus at most six actual finite backoff/server-cooldown intervals; actual elapsed time may be longer when closed or timers run late. These waits do not reset the attempt budget. Independently confirmed successful chunk/phase progress starts the next finite suboperation; neither repeated 202 nor a health probe is progress. Persist attempt admissions and nextEligibleAt through entry CAS so sibling tabs or reopening cannot reset the failure budget or shorten a server cooldown. A single cancellable same-ID timer rechecks epoch/identity when it wakes. On exhaustion pause with encrypted content/progress intact and a plain Retry original action; no self-rearming timer starts a new episode. Reconnect and reopening only resume remaining attempts/cooldowns; they NEVER reset an exhausted budget. A new submission starts only its own entry. Only explicit Resume original request authorizes another bounded episode for that held entry; flapping connectivity cannot manufacture repeated batches. Timeout after invocation remains uncertain and never permits a changed ID/body. Deduplicate by scope/original request ID and retain phase/reason/attempt metadata locally without message text. No automated operator notice source is added. Enumerate all eligible scoped entries on approved dashboard start/reconnect, independent of which chat is open. No closed-browser background delivery is promised.

Assign each entry a monotonic per-scope/per-conversation sequence in the same atomic admission transaction. This orders successful durable admissions; overlapping uncommitted preparations in different tabs do not reserve a queue position before commit. The delayed-upload test commits the earlier entry before starting its upload and admitting the correction. Before a final POST admission, atomically check earlier pending entries in that conversation; a second tab cannot overtake an earlier upload. Keep blocked later messages visible. A held predecessor blocks automatic final admission until accepted or explicitly removed; provide the deliberate Send before this held message action for a later entry, recording only the specific predecessor IDs the user chose to bypass without changing its frozen application body or original ID. It is never a broad skip-all flag: another earlier uploading entry retains its place unless separately explicitly included. Test a held and an actively uploading predecessor together. Never infer permission to bypass from a timeout or page navigation. Test two tabs with an earlier delayed attachment and a later text correction, plus explicit held-predecessor bypass.

Old sessionStorage rows migrate only through a successful encrypted commit with a stable scope/request-ID import receipt in the same transaction, then removal of the old row. Retain that content-free receipt through accepted/local entry removal while the legacy source could survive; a crash between stores must not permit re-import after removal. Logout invalidates the old session before legacy import, persists an origin-wide legacy-retired marker with that invalidation, and retires its known source rows. Every new-client startup/import and resumed sibling checks that marker before reading/rendering legacy text; once retired, untagged legacy source rows are erased on discovery, never re-imported into a fresh sign-in or shown in its tray. A suspended sibling is tested through logout and sign-in with both plaintext storage and tray empty. Untagged legacy rows from an unsupported old client cannot regain new-format session eligibility after this explicit logout boundary. Never copy an unsupported legacy row into a new automatic operation. Preserve original IDs/text/upload descriptors. An untagged legacy row cannot prove that no intervening sibling-tab logout occurred: import it as held for explicit review, with zero automatic sends, even after fresh sign-in. Auto-replay requires a proven same-session epoch plus an exact recognized App/Telegram shape whose original path/body can be reconstructed; unknown fields, missing original Slack holder or actor mismatch become retained review items. Never guess a prior destination or throw away a legacy row before durable import.

## Minimal Server Foundation Repairs

Upload start must perform retained-result lookup, then request-ID age validation before any NEW allocation, with reservation retention covering the entire admissible ID window. Keep the existing upload-start age ordering; test lost acknowledgment followed by pruning/expiry yields zero new allocations. Upload start must reserve its immutable request before creating media state. Handle full/refused/conflicting reservations before any allocation. A reservation failure returns a real service error before effects. After allocation, finish must durably record the result before success is returned; a failed finish or crash leaves an entered/unknown reservation and holds exact-ID recovery rather than allocating again. Do not suggest a new upload ID after uncertainty. A recorded result replays its original upload identity and status; no fake durability capability is advertised. This conservative protocol may retain an unreferenced upload until existing expiry, but cannot allocate a second upload from the same admitted start ID.

App and Slack final sends apply request-ID age validation after retained-result lookup and before any NEW effect, including exact emergency stops. Keep their existing feature/rate exemptions for a valid fresh stop. An accepted old stop with its request record pruned must not act on a later session. Replays whose accepted result remains retained return the same message identity even after upload expiry; test this route ordering across App, Telegram and Slack, including current authorization checks.

## Real Updating State

Extend existing net-state/lifecycle plumbing with generation-bound catch-up work and a Chats reconnect hook. A successful health request starts recovery, not completion. Updating stays through actual current list/open-history reads and required App event pages. A stale completion cannot clear a newer offline state. Definite auth/feature/conversation outcomes end catch-up with their real UI state; network/read failure remains Connecting/Waiting for network and retains retry behavior.

Reconnect refreshes in place; it never remounts a live composer. A Chats page that initially showed Retry must retry its startup when connectivity returns, even though ordinary refresh skips self-refreshing pages. Queue draining starts separately: long uploads do not keep received-history catch-up permanently Updating. Keep chat responses outside net-state's persisted status-cache allowlist.

## Capability And Awareness

Add a versioned `outbox` support field to the existing bearer-only, no-store browser status answer. It reports local server support for existing signed text/media idempotency, not browser storage success, acceptance or delivery. The production route wires it to substantive native-conversation/request/media dependencies and actual enablement; absent/off/unmounted support is false/unknown. Slack writes are local-only: mobileSlackRoutes refuses a body holder unequal to the serving machine before writing; only history reads can forward. Recovered Slack final POST requires the captured holder to equal the freshly supported serving machine. Unknown/older remote holders are held with zero recovered writes, not vouched for by local capability. No new holder write-forwarding protocol is introduced. The support answer also carries mobilePairing.browser.outboxRecoveryGeneration (default "1"), captured in each entry. Every recovered attempt requires the entry's captured/reviewed generation to equal the fresh current generation; mismatch holds for explicit LOCAL review in that browser profile. The restoration operator advances this generation while setting outboxEnabled=false before serving the new release. Re-enabling server support does not release an absent/unreviewed profile: each old-generation entry still holds until its user reviews and explicitly resumes it locally. Test two profiles with the second closed until after re-enablement. A newer client holds its durable queue on an older/unsupported server instead of dropping safety metadata. No new send endpoint or signing format is needed.

Add one feature note through the existing awareness registry. Verify both generateClaudeMd and existing-agent migration include it. Tell agents that pending content is browser-local, an open dashboard resumes it, and Queued is not Delivered. Do not invent server access to browser queue contents or encourage a new send while its original is retained.

## Multi-machine posture

machine-local-justification: physical-credential-locality

Machine-local BY DESIGN. The unsent encrypted content belongs to this origin/browser and the approved signing identity, not an agent-wide received-message store. If the serving machine/key changes, original-scope bytes remain encrypted and are not silently re-signed or transferred. The current UI lists only its matching identity; reviewing an older scope requires restoring/selecting that original identity. This increment does not provide an aggregate decrypted view of other identities. Once accepted, the existing signed conversation/event transport owns normal message replication. Credentials never leave the browser. Browser status is a local capability, never a whole-agent delivery verdict; dark/old holders are unknown/held. A local pending-sends view exposes count, phase, held reason and queued time from actual encrypted rows, plus content-free admission/accepted/held/failure counters and acceptance duration from actual transaction/result transitions. These distinguish zero admissions from all accepted; they are not inferred from current row count. No received content or remote telemetry. A metrics/storage/decrypt failure is unknown, not zero. Successful admission and actual durable acceptance are the corroborating transitions. No automatic user notices, URL generation or one-voice sender is added.

## Frontloaded Decisions

The assigned card authorizes browser-local pending content retention; it does not authorize received-history caching. Use existing browser identity and original request IDs, separate origin-local AES-GCM storage, atomic commit before clear, durable session epoch/revision fencing, immutable suboperations with conservative uncertainty, existing server effect authorities, in-place generation-bound Updating, and existing registry awareness/migration. These are the thirteen classified decisions below; no new operator ask or cheap-to-change approval tag is needed. Initial serial file preparation is reversible and does not alter file eligibility.

The old silent 50-row discard and client-only 23-hour loss path are not retained. Recovery has explicit bounded execution rather than a new content/age eligibility quota. Inherited resource and retry defaults and each route's age-before-effects ordering received independent contest.

## Decision points touched

| Decision | Classification |
|---|---|
| Exact captured identity/destination/request/body | invariant; basis: enumerable-domain; evidence: existing signed canonical request and payload-hash reservation bind these fields |
| Ordinary queue commit before composer clear/network (fresh live stop exception above) | invariant; basis: irreversible-consequence; evidence: clearing the sole draft/file handle before retained bytes can lose the user's unsent content |
| Encryption codec/schema/nonce/tag | invariant; basis: enumerable-domain; evidence: version1 selects WebCrypto AES-GCM parameters and bound authenticated data; these are codec choices, not history/content quotas |
| CAS epochs and exact key cleanup | invariant; basis: enumerable-domain; evidence: matching revisions/identity prevent stale writes, actor substitution and deleted-row resurrection |
| Replay/expiry/result permission | invariant; basis: external-constraint; evidence: existing server request-age, idempotency and current grant checks remain authoritative before effects |
| Unknown/conflicting result | invariant; basis: irreversible-consequence; evidence: issuing a fresh message ID can create a second real send after uncertain acceptance |
| Fixed media size/count/chunk and retry bounds | invariant; basis: external-constraint; evidence: existing advertised media limits, upload lifetime and server rate/retry authorities; values are not raised or claimed physical eligibility truths |
| Cross-tab automatic ownership / manual physical duplicates | invariant; basis: enumerable-domain; evidence: origin-wide Web Locks own automatic active work; without that primitive automatic drain holds; manual exact IDs/body plus server idempotency preserve effect safety |
| Saved exact emergency stop | invariant; basis: irreversible-consequence; evidence: a saved stop lacks current-session intent; hold intact until a new explicit user Send, using the canonical exact set only |
| Conversation sequence / held predecessor | invariant; basis: enumerable-domain; evidence: admission sequence orders distinct operations; only an explicit user Send this first override can bypass an earlier retained operation |
| Drain episode brakes | invariant; basis: enumerable-domain; evidence: enumerated physical attempts, persisted cooldowns and conservative retained-content exhaustion; inherited six retries/20s are reversible operational defaults rather than universal safety or content-eligibility floors |
| Updating/fresh transition | invariant; basis: enumerable-domain; evidence: current generation's actual required reads/pages, not probe success or elapsed time |
| Review/re-author a held message | judgment-candidate; floor: preserve original content and ambiguity, no automatic new ID or changed actor/body; arbiter: the user's explicit new send after reviewing the conversation; fallback: retain held |

## Tests, Rollback And Completion

Unit: real WebCrypto round-trip/tamper/part binding, nonce updates, scope/CAS/cleanup, exact-body state transitions, quota/abort leaving draft intact, changed actor during signing, old-row migration, no silent pruning and generation-bound Updating. In-memory storage fixtures are logic seams, not durability evidence.

Integration: real signed HTTP App/Telegram/Slack text/media start/chunk/status/send, replayed upload IDs, lost responses, server expiry/current grants and Web Locks two-consumer automatic and no-lock explicit-fallback paths. Browser-support field uses real initialized dependencies and refuses unsupported/off paths.

Production lifecycle: actual AgentServer/native initialization with a real isolated Chrome profile, WebCrypto and IndexedDB. Send offline text/files, close/reopen tab and browser with same profile, reconnect without opening the original chat, interrupt upload and final acknowledgment, test retained-result replay after media expiry and stale stop after request pruning, and require one message effect with exact content. Exercise two tabs, no-Web-Locks automatic hold plus explicit recovery, quota/transaction abort, sign-out/Forget/revocation, newer draft protection and Updating until real catch-up. No production account, bot, profile or live user send is used. A skipped browser test does not establish durability; real browser acceptance is a completion gate.

Review includes security/privacy, scalability/storage pressure, adversarial races, integration/migration/multi-machine, decisions/fixed limits and prior lessons, plus actual configured external review. Full exact-head verification stays with throughput, publishing with Chief. Stage/test only this increment; do not absorb the pending message-link code.

Supported rollback retains the queue/epoch/logout/device-cleanup shim and disables new draining through `mobilePairing.browser.outboxEnabled: false`. The support field then says disabled and existing rows stay encrypted/held; sign-out still invalidates and clears them. Test that flag-off path. Enrollment schema remains unchanged. A full pre-feature UI/binary downgrade is outside supported rollback: it cannot clear or prove the cancellation state of a new queue, and fresh active-key status alone does not establish continuity across it. Never claim that unsupported downgrade automatically recovers or cleans pending sends. After a full historical downgrade, the enforced restoration precondition is to set mobilePairing.browser.outboxEnabled=false AND advance mobilePairing.browser.outboxRecoveryGeneration to a new unique value BEFORE starting/serving the new release; its status then forbids every queued HTTP attempt until explicit queue review and re-enablement. Include that exact configuration step in the rollback artifact, and test downgrade-style retained rows plus old-style sign-out against a restored flag-off server: zero attempts before review. This is a deployment precondition, not an invented runtime detector of historical logout. Ordinary supported release rollback uses the retained shim rather than claiming old bytes safe. No key export or destructive migration.

## Maturation plan

- **ladder:** mobilePairing.browser
- **dark-window:** follows the existing browser development-agent gate; the fleet stays dark until supported-browser and privacy/identity/rollback acceptance is recorded. outboxEnabled=false retains the cleanup shim and holds recovery.
- **test-agent-live:** real isolated Chrome profile, production AgentServer initialization and signed HTTP prove committed text/files survive closure and recover one logical effect; record exact source version and non-skipped receipt before live-owner use.
- **dev-agent-live:** the verified release runs on Echo, then actual authorized owner-browser offline/reconnect interaction and Telegram/Slack display receipts are recorded; a code commit does not satisfy this rung.
- **fleet:** default-on rollout remains a separate reviewed release after supported-browser, identity, logout, rollback and local profile-generation boundaries pass. Existing browser fleet gate is not loosened here.
- **graduation criterion:** the exact-version browser/profile and signed HTTP matrix passes; complete coordinator-owned checks are green; actual authorized user-channel delivery/appearance receipts exist; no open queue-loss, duplicate-effect, identity or cleanup defect remains. Existing generic browser sign-in counts alone never satisfy this criterion.

Maturation owner: Echo/topic145738/card above. test-agent-live requires the actual browser/profile and signed HTTP evidence; dev-agent-live also needs normal verified release plus actual owner browser interaction, fleet needs supported-browser and identity/rollback boundaries. Use existing feature-maturation review carrier with version-bound evidence, not ordinary chat counts; no new watcher or automatic alert. Until those proofs exist, leave the card open. Live user-channel acceptance for Telegram/Slack is a later rollout gate requiring an authorized test conversation and actual rendering receipt; isolated provider fixtures are not live delivery proof. A code commit is not the card completion claim.

## Open questions

None.

## Platform references

Use browser-native operations, not a new cryptographic construction: [W3C Web Cryptography recommendation](https://www.w3.org/TR/2017/REC-WebCryptoAPI-20170126/). Respect transaction lifecycle and explicit abort/commit behavior described by the [IndexedDB specification](https://w3c.github.io/IndexedDB/#transaction-lifecycle). Automatic same-origin recovery ownership follows the [Web Locks specification](https://www.w3.org/TR/web-locks/). Actual profile/restart tests establish this implementation's behavior; standards references alone are not evidence of a successful save.

## Related work

```related-work-json
{
  "observedAt": "2026-12-26T21:19:24Z",
  "paths": [
    "dashboard/console/console.js",
    "dashboard/console/outbox-runner.js",
    "dashboard/console/promises.js",
    "dashboard/console/chat-outbox.js"
  ],
  "keywords": [
    "web-chat-durable-outbox",
    "chat-outbox",
    "LOGOUT_FENCE",
    "outbox",
    "signs out",
    "sign-in ends"
  ],
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "The lists of projects, work projects and initiatives were searched by their whole text for the terms on the web chat, the saved messages and the sign-in. Three initiatives match, no project.",
      "locator": "evidence:projects-read-20261226",
      "matchCount": 3,
      "matches": [
        {
          "ref": "telegram-parity-6",
          "decision": "set-aside",
          "reason": "It is about opening the web chat instantly and without a connection. What happens to waiting messages when a sign-in ends is decided here."
        },
        {
          "ref": "feedback-cba14149-3a56-4e2a-abfc-c020115fa35a",
          "decision": "set-aside",
          "reason": "It is about reading a conversation again after it is opened, not about messages that wait to be sent."
        },
        {
          "ref": "feedback-c88760d9-b2a9-4384-b884-afbe84baa445",
          "decision": "set-aside",
          "reason": "It is about the list of sent messages on the servers of several machines, not about the store in a browser."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "All specifications were searched for the name of this document, the store, the mark between tabs and the words on signing out. One other document names it.",
      "locator": "repo:docs/specs/native-device-stop-phrases.eli16.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "native-device-stop-phrases",
          "decision": "set-aside",
          "reason": "It decides which short messages stop work at once. This change leaves that as it is."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "All three open pull requests were read by title and by changed file. None changes the pages or documents named above.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 0,
      "matches": []
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "The commits of the last 14 days that changed the three pages, the store or this document were read by title.",
      "locator": "https://github.com/JKHeadley/instar/commits/main",
      "matchCount": 2,
      "matches": [
        {
          "ref": "#5274",
          "decision": "set-aside",
          "reason": "It closes only the form that was opened. It does not touch signing in or saved messages."
        },
        {
          "ref": "#4857",
          "decision": "reuse",
          "reason": "A saved message that changed is read again and not taken for a missing one. This change relies on that."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "The project registry was read. No project matches the terms above.",
      "locator": "evidence:projects-read-20261226",
      "matchCount": 0,
      "matches": []
    }
  }
}
```
