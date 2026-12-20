---
related-work-review-sha256: b7cc714e0eb5526a4b243f4c961bec7ba2fddcadd7beb4b670eba7e4864245bb
title: "Selected Local Conversation Import"
slug: "local-history-native-contract"
author: "echo"
parent-principle: "The Person Decides; the Agent Does the Rest"
approved: true
approved-by: "echo — read convergence report; all six targeted perspectives resolved final findings; ordinary backend design, no constitutional amendment"
review-convergence: "2026-11-23T09:46:03.043Z"
review-iterations: 6
review-completed-at: "2026-11-23T09:46:03.043Z"
review-report: "docs/specs/reports/local-history-native-contract-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
cross-model-review-reason: "Rounds 1,4,5,6 substantive; 2,3 timeout. Round6 negative findings resolved at cap with all six internal targeted perspectives; no external rerun on corrected body, no different-family claim. Live conformance unavailable under zero-Claude restriction."
single-run-completable: true
frontloaded-decisions: 7
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Selected Local Conversation Import

## Problem statement

Copy explicitly selected Claude Code and Codex session files into private Instar history through native upload, preview and a fresh copy confirmation. Reuse the existing signed native transport, parser/snapshot foundations and private history store. Never open a client-supplied server path. A selected file is source material, not an instruction, connection, credential migration or job.

Apple owner echo-instar-apple-app-rebuild confirmed source d895ffb has signed ImportedData.post and fresh ZIP confirmation but no picker/host grant (handoffs6e7dc5e0 and7abe53d3,2026-11-22). Server owner143810 proposed path grants; round1 rejected their unproven locality and moved to native selected-byte upload. Native transport agreement remains explicit below. Existing ZIP route prefix is /mobile/imported-history.

## Smallest useful step

The first change checks bounded, signed requests from an active owner phone and holds one exchange through cleanup. The router has no default service. Registering the approved paths alone would be simpler, but that would leave the exact request bytes and the cleanup lifetime untested.

The disposable pilot restriction still applies. A successful synthetic copy cannot authorize a real copy. While that restriction remains, the team can test request framing, signature checks, cancellation and cleanup without reading personal history. The standalone router exposes no runtime switch. The full import feature still needs its own rollout entry, storage measurements and confirmation on a real device before anyone can use it.

## Related work

```related-work-json
{
  "observedAt": "2026-12-20T08:38:52Z",
  "mergedLookbackHours": 48,
  "paths": [
    "docs/specs/local-history-native-contract.eli16.md",
    "src/server/signedLocalHistoryIntake.ts",
    "src/server/mobilePairingRoutes.ts",
    "docs/specs/local-history-native-contract.md",
    "tests/integration/signed-local-history-intake.test.ts",
    "tests/unit/mobile-session-terminal.test.ts"
  ],
  "keywords": [
    "local history",
    "local-history",
    "history import",
    "imported history"
  ],
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "evidence": "The project list returned 35 rows. One active project matched the import and setup terms.",
      "locator": "evidence:local-history-project-search",
      "matchCount": 1,
      "matches": [
        {
          "ref": "Easy setup",
          "decision": "extend",
          "reason": "Keep the existing owner for the import journey and the hold on copying real data."
        }
      ],
      "limit": "The search covers project titles, descriptions and goals visible to the reviewer."
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "The local registry lists one repository. Its existing mobile pairing rules own device admission.",
      "locator": "repo:src/server/mobilePairingRoutes.ts",
      "matchCount": 1,
      "matches": [
        {
          "ref": "Instar",
          "decision": "reuse",
          "reason": "Keep the native owner verification and existing route inventory."
        }
      ],
      "limit": "The registry describes this workspace only."
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "The path search returned twelve open changes. Eleven share the device route file only.",
      "locator": "evidence:local-history-intake-claim-check",
      "matchCount": 12,
      "matches": [
        {
          "ref": "#3955",
          "decision": "set-aside",
          "reason": "Only the shared mobile route file overlaps. Keep its separate feature outside this router and recheck the route inventory at refresh."
        },
        {
          "ref": "#3884",
          "decision": "set-aside",
          "reason": "Only the shared mobile route file overlaps. Keep its separate feature outside this router and recheck the route inventory at refresh."
        },
        {
          "ref": "#3879",
          "decision": "set-aside",
          "reason": "Only the shared mobile route file overlaps. Keep its separate feature outside this router and recheck the route inventory at refresh."
        },
        {
          "ref": "#3869",
          "decision": "set-aside",
          "reason": "Only the shared mobile route file overlaps. Keep its separate feature outside this router and recheck the route inventory at refresh."
        },
        {
          "ref": "#3835",
          "decision": "set-aside",
          "reason": "Only the shared mobile route file overlaps. Keep its separate feature outside this router and recheck the route inventory at refresh."
        },
        {
          "ref": "#3823",
          "decision": "set-aside",
          "reason": "Only the shared mobile route file overlaps. Keep its separate feature outside this router and recheck the route inventory at refresh."
        },
        {
          "ref": "#3820",
          "decision": "set-aside",
          "reason": "Only the shared mobile route file overlaps. Keep its separate feature outside this router and recheck the route inventory at refresh."
        },
        {
          "ref": "#3818",
          "decision": "set-aside",
          "reason": "Only the shared mobile route file overlaps. Keep its separate feature outside this router and recheck the route inventory at refresh."
        },
        {
          "ref": "#3812",
          "decision": "set-aside",
          "reason": "Only the shared mobile route file overlaps. Keep its separate feature outside this router and recheck the route inventory at refresh."
        },
        {
          "ref": "#3810",
          "decision": "set-aside",
          "reason": "Only the shared mobile route file overlaps. Keep its separate feature outside this router and recheck the route inventory at refresh."
        },
        {
          "ref": "#3809",
          "decision": "set-aside",
          "reason": "Only the shared mobile route file overlaps. Keep its separate feature outside this router and recheck the route inventory at refresh."
        },
        {
          "ref": "#3805",
          "decision": "extend",
          "reason": "Keep the intake router in this change and retain the owner phone checks."
        }
      ],
      "limit": "The search used the six listed paths. It cannot identify work on other paths."
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "The two-day path search returned no merged matches.",
      "locator": "evidence:local-history-intake-claim-check",
      "matchCount": 0,
      "matches": [],
      "limit": "This covers only the paths and lookback supplied to the claim check."
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "The keyword search found six documents. The intake contract was also read directly.",
      "locator": "repo:docs/specs/local-history-native-contract.md",
      "matchCount": 7,
      "matches": [
        {
          "ref": "docs/specs/canonical-records-and-work-discovery.md",
          "decision": "set-aside",
          "reason": "This document mentions history but does not own the signed intake route."
        },
        {
          "ref": "docs/specs/collector-drop-detection.eli16.md",
          "decision": "set-aside",
          "reason": "This document mentions history but does not own the signed intake route."
        },
        {
          "ref": "docs/specs/history-import-verification-repairs.eli16.md",
          "decision": "reuse",
          "reason": "Preserve existing history verification, local storage and import boundaries."
        },
        {
          "ref": "docs/specs/imported-history-never-syncs.eli16.md",
          "decision": "reuse",
          "reason": "Preserve existing history verification, local storage and import boundaries."
        },
        {
          "ref": "docs/specs/topic-history-import.eli16.md",
          "decision": "reuse",
          "reason": "Preserve existing history verification, local storage and import boundaries."
        },
        {
          "ref": "docs/specs/topic-history-import.md",
          "decision": "reuse",
          "reason": "Preserve existing history verification, local storage and import boundaries."
        },
        {
          "ref": "docs/specs/local-history-native-contract.md",
          "decision": "extend",
          "reason": "Keep the existing selected import contract. Clarify the pilot and separate the router from service rollout."
        }
      ],
      "limit": "The keyword search checks titles and headers in the checkout. The intake contract is on the candidate tree."
    }
  }
}
```

## Intended outcome and governing constraints

The person chooses the private history to bring over and approves the exact preview; the agent performs acquisition, validation and copying. This serves The Person Decides; the Agent Does the Rest (master rule120), while exact authority and least revelation, recorded causes, bounded work, truthful completion, team privacy and single-provider operation remain governing constraints. Engineering resource defaults are owned implementation policies, not new constitutional limits or a request for operator approval. No amendment to the constitution or protected list is proposed.

## Team posture

All supporting modules are role-neutral and accept no owner identity from the manifest. The complete v1 native intake is an explicit owner-only exception: it handles that owner's personal provider account/local-session material and has no signed team grant to inspect another person's source files or disclose private imports. Current owner admission and historical per-record owner claims are separate requirements. Members and guests do not gain access through possession of an operation id, a paired signature alone or membership; denied reads must not reveal existence or counts. This intake introduces no sharing authority or share flag. Any separately supported sharing uses the owner's signed team record; a role label or unsigned body cannot widen it. A team of one uses the same path. Full HTTP/native proof includes member and guest negative neighbors before availability is claimed.

## Existing foundations and prerequisites

- Pending3388: mobileOwnerDeviceAdmission, privateImportedHistoryOwner, signed private search. These are not physical host attestation. Existing raw list/read is still broad; it must be tightened as part of this integration.
- Pending3387: ImportedHistoryStore.withWriter common cross-process writer, addConversation/flush, private directory checks and immutable-publication patterns. ArchiveStaging and AcquisitionArchives are NOT chunk stores or this operation’s cleanup owner.
- Local foundations: localSessionParsers, snapshotLocalSession and its current per-file byte ceiling; explicit non-user Codex sessions refuse. Existing parser returns representation and supports expectedRepresentation, but callers alone cannot preserve it across restart.
- Signed binary transport: DeviceRule.body='octet', req.rawBody signature verification, CHUNK_BYTES=1MiB from appMediaTypes. Reuse framing/authentication only, never media storage, member grants, events or replication.

## Proposed design

### Origin, identity and owner admission

A hostname/origin pin is NOT a physical-machine proof: the paired hostname may legitimately move to standby after a challenge. Retain no-redirect/no-cross-machine fallback, but protect every private body and private response with a target-authenticated application channel. A standby may receive opaque ciphertext, never private plaintext. Do not promise zero network traffic at a relay.

Use the registered target signing-key directory and authenticated P256/Ed25519/HKDF/AES-GCM pattern already used by DesktopSession.verifyTarget and DesktopAead. Reuse crypto primitives and trusted target-key resolution only, not Desktop/PIN/operator grants or media storage. New purpose/version domain separation is mandatory. New GET /mobile/imported-history/local/targets returns registered target ids/public signing keys/capabilities under current native-owner admission. /targets is DISCOVERY ONLY and cannot establish or replace trust, even over the paired hostname. The native client requires a Keychain-protected TrustedTargetPin whose machine id/signing key came from an independent bootstrap: (a) a verified local native creation/management receipt and its owned public identity file, or (b) explicit out-of-band verification on the actual target computer, such as scanning its trusted local management display. Source fact: MacCreateAgent.enroll obtains InstallLedger.appEnroll.agentDir from its local creation process, and LocalEnroll already reads files there; MachineIdentityManager's public identity path is .instar/machine/identity.json and signingPublicKey is base64SPKI. Add only public identity pin capture to that trusted local path, never read/copy private signing keys. A free-form folder or a body local=true is not a creation/management receipt. Existing remote hostname pairing or Desktop /targets JSON alone is NOT an independent machine-key anchor. Legacy targets lacking a real pin remain unavailable for private upload with a concrete Verify Computer action; never silently TOFU the network response. Apple owns this feature-scoped pin/bootstrap UI and cache, not a new operator/root-registry grant. Challenge-supplied keys cannot replace the pin. A changed enrolled key requires the existing trusted identity/re-enrollment path, never silently accepting a replacement with the same name.

Public POST /mobile/imported-history/local/challenge remains signed native-owner-only; public here means its body contains only non-private protocol metadata: selected machine id, fresh client P256 ephemeral public key and random client nonce/purpose. Server signs a versioned canonical target-key grant with the selected machine’s registered Ed25519 identity key, binding logical agent context, target machine, current boot, device id/key hash, client nonce/public key, server ephemeral public key, salt, channel id and expiry. Client verifies EVERY binding and signature against the previously selected registered key before any private manifest or file bytes. Wrong key/id/boot/domain refuses before upload. No signing/decryption private key is replicated to standby or passed to a child/model.

Derive direction-separated256bit AES-GCM keys with P256 ECDH and HKDF-SHA256 under instar-local-history-channel-v1, using the existing Desktop crypto/canonicalization pattern with explicit new-purpose context. Publish exact cross-language golden vectors. Use uint64 request sequences starting at1, distinct request/response IV domains, and AEAD associated data binding version/channel/target/boot/device/method/canonical path and request sequence. An octet record is8sequence bytes+ciphertext+16tag bytes. Existing CHUNK_BYTES bounds the ENTIRE wire record, so plaintextChunkBytes=CHUNK_BYTES-24; advertise that derived value and use it for offsets. Full normal device signature covers ciphertext rawBody; channel authentication never replaces current owner authorization. Buffer and authenticate the complete record/tag before exposing decrypted bytes to JSON/parser/storage.

All private manifests/chunks/apply/cancel bodies and private preview/status/library responses are sealed. Non-private target discovery/handshake may be ordinary signed JSON. Only opaque channel/sequence/operation routing ids may appear outside the seal. Private search words, refs, project/name selectors and paging state use sealed request bodies, not GET URLs or headers. Response AAD binds the exact authenticated request. Client serializes requests per channel. Server atomically checks authenticated EXACT-NEXT sequence, consumes it before dispatch, and rejects duplicate/out-of-order requests even if old ciphertext is freshly transport-signed; reuse DesktopAead.decryptInput progression semantics. Server emits at most one ciphertext response for a sequence; never encrypts different content under a reused key/IV. Any ambiguous network outcome discards the channel, authenticates the same target afresh, then queries operation/idempotency state before retrying a mutation. Business request ids and chunk offsets survive transport rekeying; they do not mint new authority. Do not silently reroute to another target or expose private replies in a relay’s plaintext.

Initial channel lifecycle policy is60seconds and one current channel per native device/target/boot; a new authenticated channel supersedes the old one for future calls, with already-in-flight responses safely drained before key disposal. This is conservative protocol-resource policy, not a human review deadline. Refreshing transport does not consume or extend operation authority. Channels are charged before creation, expire/dispose without request traffic, and hold keys in memory only. Their per-channel counters/keys never resume after process loss. Any reconnect/rekey verifies the selected registered target again. Changing machine identity/key invalidates old channels before decrypt/publication. Root/native operation grants remain independent and scoped to actual owner/device/key/target/boot.

All routes require a current signed non-browser native owner through mobileOwnerDeviceAdmission AND privateImportedHistoryOwner. Retain actual admitted deviceId,userId,role,keyHash provenance. Revalidate after async boundaries, during chunk handling, after parsing and inside writer admission. No bearer-only, browser, member, peer, shared-owner-conversation or ambiguous-distinct-owner fallback.

Server machine identity is injected from trusted bootstrap options.meshSelfId and/or coordinator.identity.machineId; if both exist they must agree. No 'local', project name or request body fallback. Missing identity makes capability unavailable, not a new identity created by a request. Boot epoch uses MobilePairingService.bootId.

### Selection action and upload grant

The app keeps the frozen selection and chosen target on screen while the person reviews it. On the Upload-consent tap—not before the person reads—obtain a fresh target-authenticated channel and upload-purpose nonce, then sign/seal the frozen manifest once. A90second review must succeed with one normal upload-consent tap. The refreshable60second purpose nonce is lifecycle policy independent of signature freshness; a network failure may offer Retry with the same frozen selection/target, never force repicking or silently transfer to a new target. Issuing transport/nonce alone grants no file-copy authority.

### Native snapshot ownership

The Apple selection coordinator owns its local captures separately from server staging. Read only OS-selected/security-scoped files. Capture into a generated private0700/0600, backup-excluded app cache namespace; use authenticated streaming records with a fresh memory-only capture key, never a new persistent plaintext transcript copy or public media outbox. Use separated-purpose capture AEAD records with unique per-key file/record nonces and associated data binding capture id, file id, byte offset and an authenticated final-length/end record. Reject modified, reordered, duplicated, cross-file or truncated records before upload. Reuse the record discipline with a distinct native-capture purpose; a fresh key alone does not permit nonce reuse across blocks. Record bounded ids/timestamps/owned paths and device/account/selected-agent binding. Source names/provenance are not process arguments or logs. Hash the exact captured plaintext for the manifest; later original-file changes do not change the captured snapshot.

Before and during capture, the native coordinator enforces a device-local live free-space policy and shared outstanding-write reservations across its captures. Use the inherited disk floor max(2GiB,5percent of device capacity) as initial configurable policy, accounting for AEAD framing and metadata. Reserve each bounded block before write, recheck actual free space, and stop safely on capacity exhaustion without a silent partial selection or server upload. Previously allocated ciphertext is not double-counted as an unwritten commitment. Failed deletion remains charged. Test concurrent captures and low storage midway through a selected file; retain no plaintext, release only proven-disposed allocations and show an explicit capacity refusal. There is no arbitrary project-size ceiling on a device with sufficient capacity.

While the flow remains active, encrypted captures can support upload/retry or server-restart re-preview without another picker. Cancel, flow dismissal, terminal completion/refusal/expiry, or account/device change closes handles, drops/clears capture keys and deletes only owned captures. Apply the advertised operation lifetime with a24hour initial absolute maximum, not renewed by retries. While app runs, owned deadline disposal fires without another action. App termination loses memory-only keys; next launch removes proven-old owned encrypted runs before new capture. It cannot resume their plaintext; an interrupted server operation can still be checked through a fresh target channel. No key/bookmark is persisted merely to avoid a picker. Physical encrypted residue may await next launch/OS cleanup if the app is not running; do not claim immediate forensic deletion. Cancellation before any server contact is a required synthetic native test. Deletion failure stays charged and surfaced locally; do not forget an owned file because the flow object disappeared.

POST /mobile/imported-history/local/uploads signs and seals this PRIVATE JSON payload (not ordinary plaintext JSON):

```json
{"bootId":"current issuer epoch","selectionChallenge":"fresh issued nonce","selectionRequestId":"native action id","targetMachineId":"proven target","purpose":"upload-selected-local-conversations","project":"one selected project provenance","files":[{"fileId":"native opaque id","source":"codex","displayName":"session.jsonl","expectedSessionId":"source session id","bytes":1234,"sha256":"hex digest"}]}
```

Exactly codex or claude-code. project is the single expected project value for all files; parser must match it and expectedSessionId. File storage paths are never supplied or interpreted by server. Native picker/security-scoped read belongs to the app; app creates an immutable local snapshot before declaring hash/length. While capturing, a bounded streaming JSONL metadata scanner extracts the exact source kind and provenance from those same frozen bytes, never filenames: Claude Code top-level sessionId/cwd and supported record shapes; Codex session_meta.payload.id/cwd plus explicit source/thread_source. Subsequent identity/project bindings must agree with the first; missing, malformed, ambiguous source, conflicting identity/project, forks and non-user session markers refuse before upload. A renamed file retains the same identity. Display the exact extracted project and source label for review, then use those values in the manifest. The scanner is not an import authority or a second message normalizer; the server independently validates every record with the existing parser. Publish shared synthetic fixtures and expected metadata/refusals for both implementations, including renamed files, late conflicts, invalid UTF-8, missing headers and internal/subagent sessions. Bound each JSONL element by the same declared supported element policy; stop with explicit refusal rather than scan unbounded lines. No fallback from missing metadata to a filename or guessed project. Source metadata remains untrusted provenance. UI shows source, selected project and explicit target before granting upload/preview. Fresh confirmation to copy comes later.

Consume the challenge atomically only after admission and reservation succeeds. Grant stores issuer origin/machine/boot, principal, exact manifest fingerprint, deadline and generated storage ids. Allocate the operationId with this grant and return it in the grant acknowledgement before completion can start. The grant-time operationId is the canonical recovery handle under the full bound principal, including across transport rekeys; there is no separate upload-status route. Losing either grant or complete acknowledgement never requires guessing an identifier: selectionRequestId recovers the live grant, and its recorded operationId recovers that one operation. Completion is idempotent and cannot start a second preparation. Test dropping the complete202 after preparation starts, rekeying, and recovering the same preview through operation status. Same selectionRequestId+principal+frozen logical manifest fingerprint may return its live grant across channel rekeys; transport keys/nonces are not selection content, while target/boot/principal/source hashes remain fixed; changed material refuses. Cancelled/expired/consumed request ids retain boot-local tombstones and never recreate grants. Old boot requests refuse after restart even if their generic signature is still fresh. Tombstones need only outlive that boot’s valid request/challenge window; never evict a replay barrier early for capacity. When full, refuse new admission, not an existing barrier.

### Signed chunks and completion

PUT /mobile/imported-history/local/uploads/:uploadId/files/:fileId/chunks/:index uses signed and sealed application/octet-stream with existing CHUNK_BYTES total-wire framing and bounded pre-auth body admission. No arbitrary bearer route. Index maps to expected plaintext offset using advertised plaintextChunkBytes; serialize writes per file across requests/processes. Exact same offset+length+SHA retry returns prior acknowledgement without another append. Out-of-order or conflicting retry refuses and invalidates conflicted upload. Every chunk rechecks current bound owner/key/machine/boot, deadline and declared remaining length. Publish no source text or paths in logs/responses.

POST /mobile/imported-history/local/uploads/:uploadId/complete verifies every declared length and final SHA, closes all write handles and atomically publishes server-owned immutable raw files. All source/project/session metadata must match, or no preview is offered. Duplicate file/session destination refs within a selection refuse conflicting data rather than silently choose one. Complete returns202 with operationId; GET /mobile/imported-history/local/operations/:id returns private progress/status, so parsing does not hold an HTTP request open. This published sealed status route is also valid before complete, returning uploadId, per-file nextExpectedChunk/plaintextOffset, acknowledged bytes and phase. It is the sole recovery API. Lost chunk and completion acknowledgements are recovered by this grant-time operationId after a fresh channel; test both with only published routes.

### Parsing and preview artifacts

One combined preparation/apply/read child admission for this state directory, across devices and overlapping server runs, acquired before spawn or artifact hydration. Duplicate requests reuse operation status. Busy admission preserves confirmation. Release the child slot only after actual child exit; separate disk cleanup can remain pending without wedging the worker lane.

The parent owns generated raw staging descriptor reads, exact-byte hashing and current owner/grant checks. Extract the snapshot helper’s descriptor/UTF-8/hash reader into a shared bounded byte-reader without changing its public guarantees. Parent reads bounded blocks, checks live admission before/after every async step, and streams with stdin backpressure to a pure parse child. Parent closures and literal-true authorization are NEVER serialized to child. Child receives only validated source/expected provenance, declared byte/hash commitments and bounded stdin; early EOF/hash mismatch/pipe failure refuses. Child uses createLocalSessionParser but receives no pairing keys, bearer token or authority to open client paths.

Child streams normalized artifact bytes on a dedicated output pipe; parent pauses it to reserve each output block BEFORE disk write, then writes only into generated private exclusive artifacts. Control IPC carries bounded counts/digests/status only, no message payload or secrets. Parent validates complete metadata, EOF, final byte/hash agreement and successful child exit before atomic publication. Revocation/expiry/cancel/parent disconnect fails closed; parent terminates and awaits child on invalidation. Child closes on control/stdin disconnect and cannot publish an artifact without the parent’s current authorization. Parser computation stays out of the main server thread.

Spawn uses a fixed trusted worker entrypoint, execFile/spawn without shell, arguments containing only opaque generated identifiers and trusted policy numbers, plus an allowlisted environment. Expected session/project/display names and all manifest strings go through a bounded private input frame, never argv/process diagnostics. Drop NODE_OPTIONS, inspector/preload/diagnostic/heap-snapshot flags and agent/provider credentials. Bound diagnostic capture; expose finite refusal codes, not stderr or private content. Test parent termination and revoked authority during streaming, not only before spawn.

Initial configurable parser policy:512MiB child heap and120second per-file preparation/apply progress deadline, no automatic retry. Multi-file operations receive a fresh bounded file phase for each declared file, with the original absolute operation deadline also enforced; heartbeats do not extend either deadline. These are explicit conservative resource policies, not universal format limits; capacity/time refusal before mutation is no-copy with a smaller-selection/retry-on-capable-target remedy; after a mutation permit or claim may have been used, OOM/timeout/disconnect is interrupted/uncertain. Per-file source maximum remains the existing snapshot adapter byte support ceiling; it is distinct from MAX_ELEMENT_CHARS UTF-16 character guard. No new aggregate50MiB project cap. Several supported5MiB files may exceed50MiB total. A child-local JavaScript heap failure is parser-capacity with the mutation uncertainty rules above. The512MiB V8 heap policy is NOT a total process-memory limit: Buffer/native allocation and system-wide memory pressure remain outside it. Do not claim that process isolation guarantees the main server survives arbitrary OOM or that all targets provide a hard RSS sandbox. Keep streamed buffers bounded and monitor child RSS with a conservative configurable768MiB termination policy where supported; this is sampled protection, not a hard OS memory ceiling. Lack of supported monitoring reports that protection unavailable rather than claiming containment. Test external/native Buffer pressure in a synthetic child, its termination and normal server responses under that measured test load; publish tested platform/head and results without generalizing to host-wide exhaustion.

Generated preview files use verified private0700 directory/0600 exclusive files, pre-reserved temporary growth, atomic publication after close, recorded SHA/length and no-follow reads. Keep bounded manifest/count/digest metadata in server, not all proposals. Reparse no client-supplied JSON proposal. Delete raw upload as soon as its verified normalized artifact is ready; apply verifies normalized artifacts, not removed raw files. Their content is the immutable uploaded snapshot, not a claim that the original client path stayed unchanged.

Return {previewId,machineId,expiresAt,projects:[source/project/counts/exclusions/redactions],confirmation:{challenge,action:'copy-selected-history'},warnings}. UI explicitly confirms copying this uploaded snapshot. App may detect local file changes and upload a new snapshot; server never reopens a remote path. Restart loses approval, not a claim that an earlier copy wrote nothing.

### Durable destination identity and storage

Derive local destination originalId from a versioned unambiguous encoding of trusted stable owner userId, source and parser-normalized originalId, hashed into an opaque ref. Never use device/keyHash or a null/default owner namespace. A real stable owner profile is required. Preserve parser-original identity in the durable claim. This prevents cross-profile session collisions and write-conflict existence oracles while keeping same-profile key rotation/reimport stable.

Add ImportedHistoryStore.assertOrClaimLocalSource under active withWriter, keyed by that ACTUAL owner-scoped destination ref. Immutable claim values are owner profile, original parser identity, project provenance, representation and parser contract version. A separate project/owner key must not allow two claims for the same destination. Read existing claim before preview to pass authoritative expectedRepresentation; enforce again at apply. Body-supplied expectedRepresentation cannot override it.

Persist the claim atomically before the first message append. addConversation structurally requires a matching active local-source claim for codex/claude-code; caller memory is insufficient. Existing local content with absent/damaged claim refuses unknown-source-identity. Claim-before-append crash safely permits same-mode retry; conflicting owner/project/mode/version refuses explicit reconciliation, never blind key-domain mixing. Durable non-approval provenance is separate from ephemeral approvals and retained through cancellation/restart/partial failure.

Existing addConversation uses the conversation JSONL file, not the manifest, as message-key truth and deterministic fileFor(ref), allowing append-before-manifest retry. Reuse pending3387’s existing last-byte/newline torn-tail repair before append so an incomplete last record cannot swallow the first retried message; preserve complete stored records. Verify process termination after append and before manifest, then fresh native retry: every message exactly once and discoverable through list/read/search.

### Confirm, apply and cancel

New native copy confirmation signs POST /mobile/imported-history/local/apply {previewId,machineId,bootId,confirmationChallenge,applyRequestId}. Signature/previous selection is not a copy action. Bind challenge/request id to complete principal and exact preview+target fingerprint. Changed reuse refuses. Ephemeral same-id completed result replay adds no messages.

Apply runs in the same bounded child lane as preparation, never rehydrates whole proposals in the main server. The apply child verifies all artifact hashes/claims before first mutation, then invokes the real ImportedHistoryStore.withWriter. Expensive artifact validation is outside writer admission where possible; reopened artifact content is rehashed before use. The parent retains actual live admission and operation state; no child can mint authority from JSON. The child requests a fresh metadata-only mutation permit from the parent after writer admission and before each claim/append/flush boundary. The parent checks exact principal, preview/challenge/boot/target, cancellation and current policy, then atomically consumes the first confirmation as ready->applying. No await exists between child receiving a scoped permit and invoking that permitted synchronous store mutation. IPC loss/timeout/cancel refuses further permits. An already-issued scoped permit is an admitted in-flight boundary, even if its packet has not yet reached the child; cancellation cannot retract that admitted mutation. Applying/interrupted/uncertain outcomes cover it honestly.

The child keeps writer sections per file/conversation and releases between files, with claims/hashes preflighted for all selected files before first mutation and rechecked for each subsequent file. Later conflict/revocation produces honest interruption, not atomic success. A permit binds operation, exact destination and permitted mutation; it cannot authorize another file or a later phase. Parent death closes IPC; child stops before another permit-bound write. Parent watchdog terminates/awaits child on invalidation. Reuse real store locking and durable claims, not a proxy no-op or media store. Existing whole-conversation synchronous allocation runs in the child under the declared heap/lifetime and sampled-memory policies; this does not guarantee immunity from host-wide memory exhaustion.

Busy writer BEFORE the first mutation permit leaves confirmation unconsumed and gives retryable writer-busy. If any file/claim/permit has already progressed, later writer contention yields interrupted/uncertain with completed files and any uncertain admitted mutation; it never offers untouched reusable confirmation. Test holding the writer between two files. A fresh preview/confirmation may reconcile the retained normalized snapshot if still authorized and unexpired, or use a newly uploaded snapshot; no automatic second copy. Before first mutation, refusal means no copy. After any durable claim/append, failure or revoked authority stops further mutation and reports interrupted/uncertain; a fresh preview+confirmation and existing keys reconcile retry. After restart/lost response the app says earlier copy may have partially finished, never 'nothing copied'.

POST /mobile/imported-history/local/cancel bound to current owner/device invalidates upload or unconsumed preview. Cancellation before ready->applying prevents writes. After applying begins it blocks subsequent permits and requests stop; an already-issued scoped permit may still commit, and it cannot retract prior writes and returns applying/interrupted/completed honestly. Status never leaks another principal’s operation.

### Private library reads

New native local-source list/read/search uses POST /mobile/imported-history/local/library with a finite SEALED payload {operation:'list'|'read'|'search'|'readOverflow',ref?,query?,cursor?}. All private selectors stay inside ciphertext. This endpoint is read-only; encryption alone never authorizes data. Current unique native-owner admission and historical claim-owner filtering precede counts, existence, scan limits and pagination. Legacy archive GET APIs remain separate and ALWAYS omit local-source rows before totals/scan limits; direct local refs are uniformly unsupported there. Do not add a legacy GET opt-in that could expose search terms or mislabel local data. No bearer alias or untrusted owner header selects local records.

Read work uses the same pre-spawn bounded child admission as preparation/apply when hydration/search/sorting is needed, avoiding main-thread materialization. Every read has a server-enforced120second total work deadline starting at admission, including any asynchronous202 continuation; HTTP completion and polling do not renew it. On deadline, cancel/terminate and await actual child exit before releasing the slot, dispose read artifacts under existing accounting, and return read-timeout with an explicit fresh narrower-query retry. Test a stalled search after202, slot retention until exit and a waiting import proceeding afterwards. Responses are byte-bounded pages with explicit nextCursor/complete status, never silent truncation. Derive per-frame payload budget from the sealed transport limit and JSON overhead; existing split-message/overflow storage is read through the finite readOverflow operation in explicit pages. Opaque server-authenticated cursors bind actual owner, request/query fingerprint and read snapshot/version; changed query/owner/boot or tampered cursor refuses. A stale snapshot can request fresh read, not mix pages invisibly. Do not keep large query results in server RAM. If work cannot finish within the HTTP bound, return a sealed202 operation handle and retrieve its sealed page through operation status; no long handler blocks normal chat.

Extend the single private-body gate into a private EXCHANGE admission for these routes, acquired before body allocation/dispatch and retained until owned response buffers are drained/closed too. It includes body-less status reads; this bounds slow outbound clients and superseded channels, not just input buffers. Per-channel single-flight admission rejects concurrent/reused sequence dispatch. Busy-before-dispatch preserves mutation authority and causes a safe new-channel/status check where sequence outcome is ambiguous. Existing body/network deadlines abort owned transport and release only disposed resources; unrelated APIs are unaffected.

### Resource admission, lifetime and disposal

Copy execution is authorized only for a disposable pilot agent home with generated synthetic history. The pilot must use the real same-device ledger and preserve the greater of 2 GiB and 5% of volume capacity after outstanding unwritten commitments and the planned mutation's forward and rollback reservation. Verify live refusal before any payload write using the measured volume. Keep the apply hold for real users until several real copies have been measured for worst-case drawdown on the Studio shared volume and publication custody has approved the result. Successful pilot copies confer no authority to enable a user route or read real history.

New private namespace local-history-upload runs is excluded from git, standard backup bundles, conversation events and replication. POSIX private owner/mode requirements use verifyPrivateImportDirectory; unsupported private storage makes capability unavailable (no silent Windows ACL promise). Existing imported durable data backup posture is unchanged; new raw staging is never published as media or acquisition jobs.

Use a same-stateDir atomic reservation ledger. Before accepting source chunks, reserve declared unwritten raw bytes and metadata. Before EVERY normalized/temp output block write, reserve its additional disk cost. Before issuing each apply mutation permit, also reserve planned conversation/attachment append bytes, durable claim publication, manifest replacement and temporary-file growth. Store mutation plans are made under the actual writer lock and enforce the reserved amount; committed bytes retire unwritten commitments but remain physically charged in measured free space, including interrupted writes; publication-time accounting alone is insufficient. fs.statfs measures volume free/total; preserve existing mediaDiskFloorBytes(total) (max2GiB/5%, an inherited conservative reserve policy, not physical minimum), subtract outstanding UNWRITTEN commitments, not allocated files twice. All new private output growth updates accounting under the ledger; allocation/ENOSPC fails conservatively. Other unrelated writers can change free space; no immutable free-space guarantee. Failed cleanup and open descriptors remain charged/cleanup-pending until actual disposal.

Before body allocation or private response dispatch on these new routes, acquire one shared importer exchange lease per stateDir. This conservative configurable scheduling policy bounds simultaneous owned request AND response buffers; it is separate from the child slot and disk commitments. Existing bodyBudget header narrowing remains allocation-only, never authentication or file-write authority. Reject unknown device/upload paths before allocation where possible; the full existing signature and private-owner guard always run before persistence or an operation. Reserve the route's body bound when length is unknown; enforce existing body-read deadline, abort/disconnect/oversize cleanup, and drain/close and clear all owned request/response buffer references before releasing admission. A live held request is not reclaimed merely because its lease time passed: owner must abort/close first, or be proven dead. Busy is returned before buffering and preserves the grant. This adds no alternate signature path or weaker preflight authentication. Header-only denial-of-service remains bounded to this ingress lane under existing network controls; it cannot mint a grant or multiply buffered bodies.

Use existing UPLOAD_TTL_MS24hours as initial absolute operation/preview lifetime, not extended by retries. This is a configurable retention policy, not an authorization invariant. Revocation/cancel/deadline invalidates authority immediately. Lifecycle owns expiry disposal even without another request: one-shot deadline task per admitted operation, with bounded cleanup retries and idempotent owned-file deletion. Stop/await active child, close descriptors, delete only generated run-owned files, then release reservations. Cleanup makes three disposal attempts at1s,10s and60s after invalidation; exhausted residue remains charged and metadata-only cleanup-pending, exposed to existing degradation handling only after attempts are exhausted. No raw paths/content in notices. Expiry disposal is automated lifecycle work distinct from the owner-directed copy; existing DegradationReporter/one-voice notice machinery receives only metadata after the bounded cleanup attempts are exhausted. These retry/cadence values are reviewed policy, not universal floors. On shutdown, await child/disposal within server shutdown budget; unresolved residue remains charged.

Run records include boot id, pid and process-start identity/lock. Startup cleanup touches only proven-dead owned runs, never a live overlapping run. Track every admitted child by pid and process-start identity as well as the parent. Parent death alone is insufficient: do not reclaim its worker slot, reservation or files until both parent and every child are proven exited, or a process-held run lock proves all holders exited. An issued apply permit can survive parent death; the replacement server must retain its accounting until that child exits and reconcile durable results before reuse. Ambiguous process identity stays charged and unavailable. Test replacement-server startup while the old parent is dead and its apply child still holds an issued permit. Unknown residue is not 'missing job therefore delete'. Retained apply results/challenge/tombstone metadata counts toward ledger admission and expires only once replay windows permit. A failed clean leaves its reservation; a full ledger refuses new admission. No raw proposals in replicated state. Gate-off still initializes ledger recovery, expiry/disposal and charged residue accounting for prior operations; disabling imports never disables their safety lifecycle.

### Production wiring and user availability

Add explicit owner-only DEVICE_ALLOWLIST entries for targets,challenge,upload manifest,octet chunks,complete,status,apply,cancel and read-only library POST. Targets/handshake contain non-private metadata; private POST bodies and chunk records are sealed octets, GET bodies none with signed channel/sequence fields. Apply bounded raw parsing and complete normal device-signature validation to ciphertext, then channel authentication/decryption; never a plaintext local-history fallback. Use JSON/octet/none body types and existing pre-auth bounded parsers; do not widen media or browser grants. Construct LocalHistoryUploadService at AgentServer startup with real pairing/current admission policy, authoritative machine+boot identity, private filesystem/ledger, parser child, snapshot and store writer. Mount alongside importedHistoryRoutes after proper signature/budget plumbing. Register lifecycle disposal with AgentServer.stop. No null/no-op dependency silently reports available.

Expose contractVersion1 import availability only when the localHistoryImport development/fleet gate AND all runtime dependencies, private storage and identity are valid. Native app additionally requires its matching UI/transport implementation; Mac136 attachment release is not local import. Gate-off denies new upload/apply and invalidates unconsumed operation authority, while reporting any already-issued mutation permit honestly. Existing copied data remains owner-readable; import availability is separate from read availability.

Local-source library data uses the new sealed read-only POST contract above, not legacy GET query opt-in. Older clients receive only legacy archive sources and cannot falsely label local Codex/Claude Code data. Correct source labels are mandatory in the new native decoder. Existing copied data stays readable through the owner-filtered sealed library when imports are disabled; read availability is independent of import availability.

Add one shipped awareness entry explaining actual availability and no bearer/path fallback. Extend IMPORTED_REF_RE, native read allowlist and all raw list/read/search private-owner rules for local sources; filter each local ref’s durable claim.owner before detail/list/search/count/existence disclosure. Unknown/damaged claims disclose nothing; same-profile key rotation stays valid. Do not assume pending3388 already does this.

New optional config localHistoryImport.enabled plus parserHeapMiB=512,parseTimeoutMs=120000,uploadTtlMs=existing UPLOAD_TTL_MS,ingressConcurrency=1. The combined worker policy remains serial for this initial implementation. Fresh defaults and idempotent migrateConfig add only absent RESOURCE fields; preserve omission of optional enabled so development/fleet defaults can graduate correctly; preserve deliberate overrides. No hooks/skills or identity-file template migrations. Code-backed capabilities show effective supported limits, not hidden unavailability.

## Maturation plan

Register localHistoryImport in DEV_GATED_FEATURES and src/data/feature-ladders.json. resolveDevAgentGate reads localHistoryImport.enabled: omitted is live only on development agents and dark on fleet; explicit true/false is respected without weakening owner/storage/dependency gates. This is an ordinary feature default, not an invitation to report the native action as completed. Reads of already-copied private data remain separately authorized when imports are off.

- **test-agent-live:** production AgentServer three-tier lifecycle on an isolated synthetic owner agent: both source kinds, genuine signed chunk upload, preview/fresh apply, owner/boot/origin denials, partial-write/restart/idempotency, exact source labels and cleanup. Test-as-self verifies the installed production server path before shipping, not only source-only wiring.
- **dev-agent-live:** after a candidate is installed, Echo and the Apple owner exercise the real matching native client against a separate Echo-owned development rig with synthetic files and a synthetic owner. Never seed the operator’s live private library or send tests into the operator’s chat. Record exact server/client heads, target identity, actual picker/consent/chunk/copy actions, wrong-origin zero private plaintext (opaque ciphertext may transit a standby), read/search and restart retry in upgrades/evidence/local-history-native/dev-agent-live.json. This is live installed-client proof, distinct from in-process HTTP tests.
- **fleet:** initially dark by the registered development gate. Graduation changes the default in its own reviewed PR only after the named evidence passes. An explicit operator opt-in remains possible; capability still reports missing native/runtime dependencies truthfully and never offers a path/bearer fallback.
- **graduation criterion:** actual test-agent and installed development/native evidence for BOTH implemented source kinds passes on the relevant release heads; required full verification is green; no unresolved ownership, origin, replay, duplication, cleanup or corruption failure remains. Native owner confirms its matching source/UI acceptance result, not just transport feasibility. No arbitrary event count substitutes for these boundaries.
- **dark-window:** checkpoint14days from the first released candidate containing this feature, never reset by a doc edit or retry. At the checkpoint the existing maturation board records pending proof and the owning Easy Setup work records a concrete completion action or explicit retirement; it does not silently extend darkness or auto-enable. The14day checkpoint is a reviewable delivery policy, not a security floor or minimum waiting period; graduation may occur earlier when the criterion passes.
- **ladder:** not applicable: the standalone signed intake router has no runtime service or flag. The full import implementation registers the planned localHistoryImport ladder.

Maturation is tracked by existing MaturationLadderService/feature evidence and its owned notification rules, not a new unbounded notice loop. Source/server construction can progress now under the owned v1 contract; the complete native journey remains a completion gate. This plan adds no test traffic to the operator root.

## Decision points touched

- Native unique-owner admission and exact principal binding — invariant; basis: irreversible-consequence; evidence: another profile/device would disclose or mutate private history.
- Registered target-key authentication, sealed private data and boot challenge before private upload — invariant; basis: irreversible-consequence; evidence: wrong-host refusal after receiving plaintext already discloses it, and hostname routing can change after challenge; old boot replay recreates authority.
- Source kind — invariant; basis: enumerable-domain; evidence: only codex/claude-code adapters implement this action.
- Chunk offset/hash/declaration and consume-once — invariant; basis: irreversible-consequence; evidence: replay or conflicting chunks change unpreviewed content or repeat mutation.
- Durable destination-ref representation/owner/project claim — invariant; basis: irreversible-consequence; evidence: changing key domains after restart appends duplicate/misowned history.
- Writer serialization and honest interrupted state — invariant; basis: irreversible-consequence; evidence: concurrent append/manifest updates or false atomicity conceal private-history corruption.
- AEAD nonce/sequence uniqueness and authenticated tag before plaintext — invariant; basis: irreversible-consequence; evidence: key/IV reuse or unauthenticated plaintext exposure defeats confidentiality/integrity.
- Chunk bytes — invariant; basis: external-constraint; evidence: existing signed raw-body route parser/CHUNK_BYTES supports at most1MiB per encrypted record including24byte AEAD overhead; use more chunks for larger files.
- Per-file support ceiling, parser heap/lifetime, challenge/channel/native-capture/operation expiry, channel scheduling and cleanup retry values and maturation checkpoint — judgment-candidate; floor: bounded isolated work, no partial silent truncation or authority extension; arbiter: reviewed configurable server resource policy; fallback: explicit no-copy capacity/timeout refusal and fresh authorized retry, never raise authority or erase charged residue. Exact initial values are implementation policy, not universal safety claims.
- Disk reservation before writes — invariant; basis: irreversible-consequence; evidence: accepting writes beyond the measured physical capacity and outstanding commitments can exhaust storage; the existing measured disk floor remains the conservative policy.
- One active preparation/apply/read child and one private exchange per agent — judgment-candidate; floor: every child allocation/lifetime is bounded and this importer cannot multiply unaccounted working sets; arbiter: reviewed server resource policy selects serial child execution and one pre-body ingress initially; fallback: busy/retry without discarding grants. This is a conservative scheduling policy, not a claim that every machine can run only one parser.

## Multi-machine posture

Unified user flow transfers an explicit selected snapshot from the native device to a chosen proven target. Uploaded bytes are transferable, not hardware-bound by their old dev/ino. All private requests remain target-authenticated and sealed as well as pinned to the issuing origin; hostname handover is not assumed to preserve machine identity; generic machine fallback is forbidden. A target outage leaves a retry on that target or a newly disclosed selection action to another target, never silent rerouting.

- native-admission-key-custody: machine-local-justification: physical-credential-locality (existing enrolled device keys/current pairing authority belong to issuer; challenge/grant are that issuer’s capability, not reusable credentials on siblings).

Raw staging/preview bytes are transient operation material held by the issuer grant and disposed with that authority, not a new permanent machine-local knowledge island. Durable copied history uses the existing imported store and selected-target read/search transport; this slice introduces no library replication and does not claim machine-agnostic library contents. Moving a topic does not move a pending private approval. Native selection can be reused locally for a fresh boot challenge without repicking, but fresh preview/copy confirmation is mandatory.

## Verification

Unit: manifest/nonce/boot/principal/target bindings, staged capacity ledger races, per-file supported limits and multi-file totals above50MiB, chunk retry/conflict/order, combined preparation/apply admission before spawn, bounded ingress before body allocation/abort release, child serialization/cancel/OOM/time limit, parent death/revocation during stream, per-file deadlines without heartbeat extension, preview artifact hashes and tamper, durable claim/collision/version/legacy unknown mode, cancellation boundary and result fingerprint. Disposal tests include expiry without requests, failed deletion/open handles, proven-dead vs live overlapping runs and no early capacity release.

Signed HTTP: browser/member/peer/ambiguous owner/other profile/device/machine denial; revoked/rotated key during upload/parsing and before writer; source/project/session mismatch; forged receipt/proposal/body admission; old signed upload manifest replay across quick restart and cancelled-id replay; invalid initial target proof sends no private record; routing switches to standby AFTER a valid challenge expose ciphertext only and no decryptable private plaintext; test fresh authentication after reconnect and response replay/tamper; fake /targets key substitution with no independent pin; private search/project/name absent from relay-visible URLs/headers/body; busy retry, partial storage and lost response.

Production lifecycle: native synthetic selection on a pinned proven issuer and signed chunk upload -> real preview -> fresh explicit copy -> list/read/search with exact source labels -> restart -> fresh confirmed retry/no duplicates. Kill between append and manifest save and test torn-tail retry. Wire real services and writer. Assert no graph/event/job/instruction activation and no media/replication publication. All3tiers and ordinary full checks required. No personal transcripts. This is finite owner-directed work, not unattended discovery/retry; deterministic authorization invariants and fresh owner review remain authority. No LLM sees raw private messages or becomes an authorization gate merely to satisfy a supervision label.

## Frontloaded Decisions

1. Native-selected immutable byte upload over registered-target authenticated sealed records only; no server path grant. One project provenance per selection, both supported source formats, explicit unsupported-file refusal, no aggregate project-size cap.
2. Registered machine-key proof and end-to-end sealed private bodies/replies before private data, real stable owner and machine identity, boot-bound purpose action and fresh preview-specific copy confirmation. An issued mutation permit is already admitted in-flight work.
3. Owner-scoped opaque destination refs and durable original identity/project/representation/version claims in the real store before append. Same-profile key rotation stays stable; wrong-owner reads/counts disclose nothing. Crash/torn-tail retry has explicit tests.
4. Explicit native encrypted-capture ownership/disposal and on-tap nonce timing; bounded parent-owned authorized streams, private child input, isolated parse/apply, shared worker/body admission, pre-write disk reservations, explicit configurable resource/retention policies, run-owned expiry disposal and charged cleanup failures. No raw history to an LLM or public media store.
5. Real production dependencies and private-owner read/search/label wiring, source-specific honest availability and awareness, absent-only config migration, full three-tier synthetic proof. No null or no-op dependency reports available.
6. Server owner143810 defines the new authoritative contractVersion1 and hands it to echo-instar-apple-app-rebuild under6e7dc5e0. Independently read app2c0087e69cb85c918971bf3f8552415941795c1e: AgentClient.authorize signs httpBody Data; MediaRequest.chunk/mediaURLRequest support signed1MiB octets; digestFile streams; OwnerPresenceViews pins challengeAnswer.route via client.on and DIRECT noRedirectSession.data(for:) rather than genericexchange. This closes transport feasibility without claiming native implementation or agreement to every field. Matching UI/adapter compatibility, wrong-origin-zero-private-plaintext and fresh-confirmation native acceptance remain completion/availability gates. Server build does not wait for a routine acknowledgement.
7. Registered development/fleet gate and maturation ladder with concrete test/installed-native graduation and14day checkpoint. Pending3387/3388 and parser/snapshot foundations are explicit source prerequisites, not assumed passing/merged. Implementation can prepare independent custody/transport modules while normal verification runs, but the complete native action is not advertised until real writer/admission/reader wiring and actual native implementation pass. Existing ZIP/provider capture work and Apple screens stay with their owners.

## Open questions

*(none)*
