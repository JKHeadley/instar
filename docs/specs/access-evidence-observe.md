---
title: "Access evidence, slice 1: record verified access per account and action, show it at the two checkpoints, and observe whether asks had it"
slug: "access-evidence-observe"
author: "echo"
parent-principle: "An Instar Agent Is Always a Multi-Machine Entity"
eli16-overview: "access-evidence-observe.eli16.md"
status: "converged"
parent-spec: "Operator-approved design 'Verify existing access before asking for help' (dashboard document b46788c5-85e3-4dfa-8acd-d0730af0fed8, version 10, id 11597c06-f4fd-4305-b4ac-3b2a4b333b2c), approved by Justin in Telegram topic 141385, message 150720, 2026-11-28 02:09 PT. This spec is the Subscription Management build of its CMT-050 part, slice 1."
review-convergence: "2026-11-28T10:44:57.789Z"
review-iterations: 6
review-completed-at: "2026-11-28T10:44:57.789Z"
review-report: "docs/specs/reports/access-evidence-observe-convergence.md"
cross-model-review: "codex-cli:gpt-6-astra"
approved: true
approved-by: "echo (Subscription Management, Mac M5 Pro), 2026-11-28 02:46 PT, after reading the six-round convergence report (docs/specs/reports/access-evidence-observe-convergence.md). The agent approves its own converged spec under 2.0 Rule 82: it amends neither the constitution nor a CODEOWNERS path, and it implements the design Justin approved (topic 141385, message 150720, design v10 11597c06)."
---

# Access evidence, slice 1

## Problem

On 2026-11-23 an agent asked a vendor's support team to rename a client-facing app before it checked the vendor portal, where the rename was available to it. It also asked an account owner for a password before it checked the existing sign-ins and approved recovery routes. The approved design names three fixes:
1. verify existing access before asking for help;
2. use an authorized recovery route before asking for a credential;
3. stop asking for a repeat Threadline approval.

The third shipped in Identity and Security Levels' CMT-2279 (delivered 2026-11-27).

Today nothing durable records what an agent has already proved it can do on an account. What exists is close, but different. The outbound review already has a held-access rule (B17, with `detectOperatorErrand` and `buildAgentReach`, `routes.ts:5437-5457`). It tells "asking the operator for access I already hold" from a genuine ask, using the browser-profile accounts, their vault entry names and an in-memory view of the other machines (sibling-machine-reach). That rule covers held access, and asks aimed at the operator. It does not cover proved actions ("I checked, and this account can rename this app"), and it does not cover asks to a vendor or another third party. The Playwright Profile Registry (`src/core/PlaywrightProfileRegistry.ts:64-90`) records which identity a browser profile holds, its vault entry names, its `loginMethod` and its `lastVerifiedAt`. It never records whether that account can perform an operation on a resource. It is also per-machine by design (`WriteDomainRegistry.ts:1039`). Nothing shows a session, at the moment it asks, which actions it has already proved. And nothing measures how often an ask was unnecessary, so a later enforcement step would have no evidence to rest on.

## Scope of this slice

Slice 1 makes the evidence durable, shows it at the two places every ask already passes through, and measures the gap. It blocks, holds or alters nothing.

**In this slice:**
- the action-evidence record, with references only;
- its replication to this agent's machines;
- the informational surfacing at the External Operation Gate hook and the outbound review;
- an observe-only ask classifier;
- observation counters with a pool-wide summary;
- the awareness entry.

**Out of this slice:**
- **Slice 2** (CMT-2065, review by 2026-12-04, merge by 2026-12-07). <!-- tracked: CMT-2065 --> It covers:
  - the authorized credential-recovery flow (the shared attempt reservation, recorded provider floors, bounded retry, the vault readback);
  - writing `completion-readback` evidence automatically from known tool results for the services the recovery flow touches.
- **The team audience:** sharing a record with a teammate through the signed sharing boundary. It is reviewed at the 2026-12-07 recurring review, once the team layer serves records like this one. <!-- tracked: CMT-2065 -->
- **A later slice, gated by the recurring model review:** any enforcement, the fenced dispatch lease and operation claim, holding ambiguous sends, and the Telegram and Slack live proofs that fleet promotion needs. None of these can be judged until slice 1's observations exist. <!-- tracked: CMT-2065 -->

## Design

### 1. The action-evidence record

There is one live record per key (account reference, service, operation, resource scope).

| Field | Content | Notes |
|---|---|---|
| `id` | sha256 of the four key fields, first 24 hex | Stable, so a re-check replaces the live record |
| `version` | the replicated envelope's hybrid logical clock (HLC) stamp | Orders writes and tombstones on every machine |
| `accountRef` | `{ profileId, service, identity }` from the Playwright Profile Registry, or `{ poolAccountId }` for a subscription account | The email already reaches the other machines: through the replicated account metadata for subscription accounts, and through sibling-machine-reach (in memory) for browser profiles. This record makes it durable on them, under `owner-private`, for this agent's own machines only |
| `service` | lower-case, the vocabulary `ExternalOperationGate.classify()` returns | |
| `operation` | lower-case kebab verb phrase (`rename-app`, `edit-redirect-uri`) | Up to 128 characters. A longer value is refused with `field-too-long`, never truncated |
| `resourceScope` | `app:<name or id>` and the like | Up to 512 characters, refused beyond that. Two operations on one account are two records |
| `evidenceKind` | `capability-check` \| `permission-result` \| `completion-readback` | A sign-in or a past success is not a kind. It stays a discovery hint in the registry |
| `outcome` | `available` \| `denied` \| `completed` \| `limited` | `limited` needs `limitation`, one of `account`, `permission`, `scope`, `policy` or `rate-limit`. The first four also need the smallest owner action, as text. `rate-limit` needs `retryAfter` instead |
| `toolResultRef` | `transcript:<sessionName>/<toolUseId>` | The only reference kind in slice 1. An `operation-log:` kind comes with slice 2, when log entries gain ids |
| `verification` | `unverified` \| `claimed` | Set at write time on the writing machine and preserved by replicas. Machine-checked levels come with slice 2 |
| `observedAt` | ISO time | Set by the server at write time, never by the caller |
| `expiresAt` | ISO time, optional | When omitted, freshness is computed on read from the defaults: 7 days for checks and permission results, 30 days for readbacks. A caller may set a time up to 90 days ahead, with an `expiryReason` |
| `provenance` | `{ machineId, sessionName }` | The server sets `machineId`. `sessionName` comes from the request's session header and is labelled claimed, because all of the agent's sessions share one bearer token |
| `ownerPrincipal`, `audience` | the account's verified owner (the registry's `owner`), and `owner-private` | `owner-private` is the only value in slice 1. Records reach only this agent's own machines, never teammates. Any other audience is refused with `audience-not-supported` |

**References only.** Free-text fields are the owner action, `expiryReason` and `revocationReason`. They are capped at 280 characters, must pass the credential-shape detector and the outbound guard's high-entropy check, and are described in the route's response as replicated short notes. The write route checks that `accountRef` names a profile account in the registry or an account in the subscription pool, and refuses anything else with `unknown-account`, so invented accounts cannot use up the shared space. The validator refuses (never truncates) over-long fields, drops unknown fields and names them, and refuses credential-shaped values. Passwords, tokens, recovery codes, screenshots and inbox contents have no field to go in.

**The action key and `actionRef`.** The canonical action reference is the record key itself: `{ accountRef, service, operation, resourceScope }`, normalised exactly as the record normalises it. Its hash is the record `id`. A checkpoint run covers an ask only when it carries a complete `actionRef` whose `id` equals a record's `id`. A match on the service alone is a discovery hint: it is shown to the session and never counts as coverage. §4 gives the exact classes for each checkpoint.

**Verification.** In slice 1, every record is self-attested by the writing session. The label says so:
- `claimed`: the record carries a `toolResultRef` (`transcript:<sessionName>/<toolUseId>`). The reference is stored but not checked in slice 1; the review reads it when it samples.
- `unverified`: no reference.

Machine-checked levels are slice 2 work. <!-- tracked: CMT-2065 --> Both need parts that do not exist today:
- `execution-matched` needs a PostToolUse result reporter, plus a log entry written at every exit of `/operations/evaluate`. Today only the legacy `evaluate()` path logs (`ExternalOperationGate.ts:467`), nothing ever writes `succeeded` (`:128`), and the hook is PreToolUse only.
- `result-attested` needs per-service result adapters.

Slice 1 therefore does not claim that any record is corroborated. The corroboration in slice 1 is the transcript sampling at the review (§4).

**What is not evidence.** An outage, a timeout or a tool error is not a capability result. The awareness entry says so, and the review's sampling checks for it. The validator cannot see the tool result in slice 1, so it cannot refuse these writes itself.

In the summary, fresh evidence counts toward `ask-covered-claimed`, which says plainly that the evidence is self-attested.

**Freshness**, computed on read:
- `fresh` until the effective expiry;
- `stale` after it;
- `revoked` when the newest version for the key is a tombstone.

**Writes and tombstones are ordered by `version`:**
- A newer write after a tombstone makes the key live again. A re-check after a revocation is a new version.
- A write older than the current tombstone is refused and counted (`stale-version`), so a delayed or replayed old write cannot revive a key.
- **The watermark.** For every key ever written, the live store keeps a small head entry (`id`, highest `version`, `deleted`) even after the record body moves to the archive. The head entry is kept on every machine, local or replica, and is what the index rebuilds from at boot. So the refusal holds across archiving, a restart and a peer catching up. Head entries are about 80 bytes each. They count toward the byte bound, and also toward a per-account head cap of 5,000 keys. Past the cap, that account's new keys are refused with `store-full`, while re-checks of existing keys still work. A head is never dropped, so replay protection is never traded for space.

The per-account caps bound each account. They do not reserve space for the others. If the shared 32 MB bound is ever reached:
- new keys are refused for every account (`store-full`), while re-checks of existing keys still replace in place;
- a replica entry that cannot be stored is refused, and is retried on the next pull, because the journal position does not advance past it;
- both are counted.

The summary reports store size against the bound, so the review sees it coming.
- Same-key writes from two machines are resolved by the envelope's existing rule: newest clock first, machine id as the tiebreak. The losing version moves to the archive, so it stays visible.

### 2. Storage, index and replication

- **Live store:** `state/action-evidence.json`, mode 0600.
  - Writes are serialized through one in-process queue and written atomically (temp file and rename).
  - The bound is in bytes: 32 MB. One account at both of its caps uses about 0.7 MB (500 live records at about 600 bytes, plus 5,000 heads at about 80 bytes), so about 45 accounts fit at their caps.
  - There is also a quota per account: 500 live records. When an account's quota is full, that account's oldest expired or stale record moves to the archive first. With none left, the write is refused with `store-full` for that account only. So one runaway writer cannot crowd out the others.
- **Archive:** `state/action-evidence-archive/YYYY-MM.jsonl`, mode 0600, append-only.
  - Replaced, expired, revoked and losing versions move here; nothing is deleted.
  - Expiry ends a record's power to count; it never erases the record.
  - Both the live file and the archive are listed in the `BackupManager` manifest, and in the `FileClassifier` as machine state that is excluded from git sync. Replication goes through the journal, not git.
- **In-memory index**, keyed by `id` and by `service`, built at boot and updated on every local write and every replica apply. A lookup at either checkpoint is an in-memory read with no disk access.
- **Replication:** a new replicated kind, `action-evidence`, built like the existing WS2 `*-record` stores:
  - it is added to `JOURNAL_KINDS` and `replicatedKindRegistry`;
  - local writes go out through `ReplicatedRecordEmitter`;
  - peers pull over the existing signed `journal-sync` MeshRpc;
  - tombstones replicate as `delete` ops;
  - the receiving side runs replica-envelope validation, which is not the writer's validation. It refuses a record whose `provenance.machineId` differs from the authenticated sender (the `failure-callout-chunk` rule, `JournalSyncApplier.ts:588`). It re-checks the schema, the field bounds, the credential-shape and high-entropy checks, and the audience. It preserves the origin's `verification`, `observedAt`, `provenance` and `version` as sent by the authenticated peer, because the receiver cannot see the origin's operation log. It wraps the stored copy in `<replicated-untrusted-data>`.

  Replicas carry `authority: remote-advisory`. They guide discovery and prevent redundant asks; the executing machine still checks its own access before acting.
- **Write order and crash recovery.** The commit point is the live store. The journal is the outbound carrier, because the coherence journal's `accepted` means queued for its flusher, not yet on disk (`CoherenceJournal.ts:53`).
  - **A local write** builds the new live state, including any displaced version in a `pendingArchive` list, then writes it with fsync and an atomic rename. The 201 is sent after this step.
  - **Archive:** the `pendingArchive` entries are then appended to the archive, idempotent by (`id`, `version`). They are cleared in the next live write. At boot, any entries still pending are appended again, so a crash before the archive append loses nothing.
  - **Journal emit:** the record is then emitted through `ReplicatedRecordEmitter.emit`, which returns `emitted` (with a `seq`), `unconfirmed`, `disabled`, `skipped`, `dropped:<journal outcome>` or `error` (`ReplicatedRecordEmitter.ts:97-113`, `:219-292`). The record's replication status starts as `emit-pending` and is saved in the live store:
    - `emitted`: the status stays `emit-pending` until `awaitDurableSeq(seq)` (`CoherenceJournal.ts:1095`) resolves. Then it becomes `queued`, meaning the entry is on disk in this machine's stream and peers get it on their next pull.
    - `unconfirmed`, `error` or `dropped` for a transient reason (the writer locked out, rate-limited or errored): `emit-retry:<result>`.
    - `disabled` (replication off) or `skipped` (no peer advertises the store): `local-only`, re-checked by the reconcile pass when the setting or the peer set changes.
    - `dropped` for a permanent reason (schema-rejected, not-replicated-kind, oversize): `emit-failed`, counted and shown in the summary as a defect, with no retry. Oversize cannot occur within the field bounds.
    - `deduped` (an exact repeat): treated as `queued`, because every emit ticks a fresh clock (`:252`), so it can only follow an earlier successful emit.

    A reconcile pass runs at boot and every 10 minutes. It re-emits every record whose status is `emit-pending`, `emit-retry:*` or missing. "Missing" covers a crash after the 201 but before the status was saved. So no durable record can be left unsent.
  - **Replica entries** are applied in stream order per origin. Each origin's last applied stream position is stored in the same atomic live-store write as the entry. At boot, each origin resumes from its stored position, and an entry applied twice is a no-op by (`id`, `version`).
  - **Ordering:** ordering decisions use each record's `version` (HLC), and progress uses stream positions, so arrivals out of order across origins are safe.
  - **Replay protection** rests on the head entries in the live store, which is the fsynced commit point. It does not depend on journal retention.
- **What a write acknowledges:** a 201 means the record is durable in this machine's live store. Its `replication` field says where the copy to peers stands: `emit-pending`, `queued`, `emit-retry:<result>`, `emit-failed` or `local-only`. Peers have it once they pull. A peer that is offline catches up on its next pull, because the entry stays in the stream. That is the existing journal guarantee; slice 1 claims nothing beyond it. The response does not claim delivery to any peer.

### 3. Routes

All routes are bearer-authenticated.
- `POST /access-evidence`: write. It returns the stored record with `freshness`, `verification` and `replication`.
- `GET /access-evidence?service=&account=&operation=&resource=&id=`: the merged read over local and replica records. Each row carries `freshness`, `verification`, `origin` (`local` or the peer machine id) and `authority`.
- `POST /access-evidence/:id/revoke` with `{ reason }`: writes a tombstone at a new version.
- `GET /access-evidence/observations/summary?since=&scope=local|pool&rows=0|1`: the counts in §4, and the content-free rows when `rows=1`. With `scope=pool`, the route fans out to each live peer with the bearer token, using the same pattern as `GET /decision-quality?scope=pool` (`routes.ts:2921`), and merges as follows:
  - numerators and denominators are summed per route and per class;
  - a route counts as `observed` if any machine observed it;
  - the window start is the earliest machine's;
  - failed writes are summed;
  - an `unavailable` list names each machine that did not answer.
  - each peer's answer passes a field allowlist before merging, the way `decision-quality` does (`routes.ts:2919-2925`), and `rows=1` is capped at 500 rows per machine.

### 4. The two checkpoints: show the evidence, and observe

Neither checkpoint's decision changes. There is a test proving each decision object (the gate's action and reason, the review's verdict) is byte-identical with the feature on and off. The responses themselves differ only by the added informational `accessEvidence` field.

**External Operation Gate.** The informational lookup and the observation sit in one wrapper around every exit of the `/operations/evaluate` route handler (`routes.ts:38677`):
- the revival block (`:38693-38716`);
- the trust-journey paths (`:38726-38759`);
- the holder proxy;
- the legacy `evaluate()` path.

**Sends through tools.** Some gated operations are sends to another party: an email send, a support-ticket create, a form submit, a chat post through an MCP tool. Their classification has `mutability` write and an operation name in a closed send list (`send`, `create-ticket`, `submit`, `post`, `reply`, `compose`, matched as a token prefix of the tool name's final segment, the way the hook's own `writePrefix` works, so `send_email` matches `send`). Those also go to the classifier, as an ask candidate.
- The classifier receives the tool name and the text fields of the tool input, scrubbed by the existing credential scrubber and capped at 4,000 characters.
- They are classed with the ask classes, under decision point `gate-send`.

This is how the 23 November vendor ask, sent by email or a support tool, is observed. A tool send carries no action key in slice 1: the hook has no field for the action being asked about, and the tool input does not name one. So `gate-send` asks are classed at service level at most (`ask-service-evidence`), never `ask-covered-*`. The coverage list names `gate-send` per service. Linking a tool send to an exact action is part of the enforcement step's design. <!-- tracked: CMT-2065 -->

A holder-proxied call is observed once, on the machine that received it, with `proxiedTo` set. On the holder, a request carrying `TRUST_ADMISSION_FORWARDED_HEADER` (`routes.ts:38747-38754`) is not observed again. The `accessEvidence` field in the answer is always the receiving machine's, and it replaces any field spread from the holder's body (`:38755`), so the pool sum counts each call once. The lookup key is the classified `service`. The response gains an informational `accessEvidence` field. It lists that service's fresh records for the account owner, each with only `id`, the enum fields, freshness, origin and verification, plus `operation` and `resourceScope` escaped and wrapped as untrusted data. A service-only match is a discovery hint and never counts as coverage.

The hook only sends non-read operations to the gate: reads exit early (`PostUpdateMigrator.ts:25443`). So the line is shown before writes, modifications and deletes, which is the moment that matters for "do it yourself instead of asking". Capability checks, which are usually reads, are not seen at the gate. The session reads evidence for them through `GET /access-evidence`.

The installed hook, `external-operation-gate.js`, is generated in `PostUpdateMigrator.ts:25495-25604` and already sends `sessionName` (`:25500`). It changes in one way: when the response carries records, the hook adds one short line, "Recorded evidence for <service>: <n> fresh; see GET /access-evidence?service=<service>", to the output of whichever branch it is on.
- **`proceed`:** a PreToolUse `additionalContext` JSON output (exit 0), which today prints nothing.
- **show-plan, suggest-alternative and identity-grounding:** appended to the `additionalContext` those branches already emit (`:25538-25604`).
- **block and ask (exit 2):** appended to the stderr text (`:25521-25534`).

With no records the hook's output is byte-identical to today's. There is a test for every branch. The change reaches existing agents through `migrateHooks()`, which always overwrites the built-in hooks. Reads usually exit before the gate (`:25443`). The exception is once the trust journey is imported: then unlisted reads reach it (`:25442`), and they get the same line.

**Outbound review.** `checkOutboundMessage` (`routes.ts:6133`; its options at `:6137-6153` gain the two fields) passes two optional request fields through the review step (`evaluateOutbound`, about `:5445-5780`) into `ToneReviewContext` (`MessagingToneGate.ts:1192`), alongside the observe-only `templateFingerprint`:
- `actionRef`: either the complete action key from §1, or a record `id`, which the server resolves to that record's key through the store. An `id` that names no record, or a revoked one, is recorded as `ask-ref-unresolved`;
- `requestKind: delegated-ask`.

The route's response gains the same informational `accessEvidence` field. A route cannot know by itself that a send is an ask, so the caller declares it:
- **`POST /messages/send` (`routes.ts:45762`) and the Threadline send (`/threadline/relay-send`, `:47521`)** do not run the outbound review: it runs only on the Telegram, Slack, app, WhatsApp and iMessage routes. They take both fields in the JSON body and get their own observe-only hook. It writes the same attempt row with `verdict: none` (no tone review ran) and schedules the classifier. It sits after the route's existing checks, and it never changes the route's answer beyond the informational `accessEvidence` field. There is a test that each route is observed, and both appear in the coverage list.
- **The Telegram and Slack relay scripts** take `--action-ref <id>` and `--request-kind delegated-ask`, placed before the topic id like their other flags, and pass them through to their routes.
  - The refresh overwrites a deployed copy only when it is recognised. So the current shipped SHAs are added to `TELEGRAM_REPLY_PRIOR_SHIPPED_SHAS` (`PostUpdateMigrator.ts:25650+`), and to `PRIOR_SHIPPED_SLACK_RELAY_SHA256` (`SlackReplyRelayInstaller.ts:5`). A customised copy gets the existing `.new` file beside it.
  - The script answers `--help-flags` with its flag list. The awareness entry tells a session to check that before passing the new flags, so a session with an old customised script never sends them as message text.
- **The awareness entry** tells sessions to pass them on a request for someone else to act.

Callers that pass nothing are still covered by the classifier, which finds asks without the caller's help (below).

**The ask classifier (observe-only).** This decides whether a send asks someone else to act or to give access, and which service it is about.
- **The floor** is the existing deterministic detectors, all run by the observer itself: `detectDeferralShape` (`src/core/deferral-floor.ts:167`), `detectOperatorErrand` (`src/core/operator-errand.ts:85`) and `detectAskWhenAuthorized`. Each is a phrase match. The observer runs it itself, so a thrown error records `unclassified` rather than "no ask". It has known recall limits (it does not see "rename", credential asks or asks to third parties), so it never decides alone.
- **The arbiter** is a separate, small model call. It runs on its own `LlmQueue` instance, the per-feature pattern the correction sentinel uses (`commands/server.ts:~20371`), on the `background` lane, with a daily cap of 50 cents and `interactiveReservePct: 0` on this instance (`LlmQueue.ts:30-31`), because nothing interactive uses it. So the background lane can actually spend the whole cap. So it can never take budget from PresenceProxy, PromiseBeacon or any other queue's users. It runs after the review has answered, off the send path, and adds no latency to any send. It receives the scrubbed text and the list of service names that have records for this owner, and returns:
  - `asksThirdParty`;
  - `asksForAccess`;
  - `target` (`operator` / `vendor-or-support` / `other-agent` / `other-person` / `none`);
  - `service` (one of the listed names, or `none`);
  - `confidence`;
  - `askCount`: the number of distinct asks it found.

  It is not merged into the tone gate's call, which would shift that gate's judgment. Feeding this record into `agentReach`, so that B17 could see proved actions, would change the gate's decisions. It belongs to the enforcement step after the review, not to slice 1. <!-- tracked: CMT-2065 --> A failure, a timeout or a cap refusal records `unclassified`, with the reason counted.
- **Known cases go in the test set:** the 23 November vendor rename ask, the password ask, and the same two asks worded differently. Status messages that are not asks are the contrast cases.

**Observation counters.** Each checkpoint run first writes one content-free attempt row to `logs/access-evidence-observations/YYYY-MM-DD.jsonl` (mode 0600, kept 120 days), synchronously, before the classifier is scheduled. It is not written to the sampled provenance log. An attempt row holds:
- an `attemptId` and `observedAt`;
- a `conversationKey`: the topic id, thread id or session name the send belongs to, or the session name at the gate;
- the transport's own idempotency key when the route has one (the message id of the send);
- the decision point and route (or adapter);
- the checkpoint's own verdict;
- an evidence snapshot taken at checkpoint time, so later classification never consults current records:
  - for the `actionRef` (if any): the matched record's `id`, `version`, outcome, freshness and verification;
  - per service with records for this owner: counts of fresh `available` or `completed` records by verification level.

  The snapshot is small, because it holds counts rather than records, and is bounded to 50 services;
- the floor's ask signals, and whether the tone gate's verdict cited B17 (the held-access rule), so the review can see where the new classes and B17 agree and disagree;
- the `actionRef` id, if any, and the matched evidence ids with their freshness and verification;
- a sha256 digest of the scrubbed text, and the tone gate's `correlationId` when the review produced one (sends settled by the deterministic floor have none, and that is counted).

The classifier's result is appended later as a completion row carrying the same `attemptId`. The summary counts each attempt exactly once:
- An attempt with a completion uses its class.
- An attempt with no completion after 10 minutes, including one interrupted by a restart, is counted as `unclassified` (`classification-pending-expired`). Attempts younger than that are shown as pending. A completion that arrives after its attempt expired is kept as a `late` row and counted as late, while the attempt stays `unclassified`, so the totals never change after the fact.

So an attempt is never lost from the denominator.

Rows are written through a fail-open wrapper. A failed write increments a counter and is never thrown.

**Summary classes**, per decision point and per route, each over its denominator. Two units are reported:
- **Raw attempts:** every checkpoint run, counted once each.
- **Review groups (heuristic):** attempts grouped by the transport's idempotency key where the route has one, or otherwise by digest within one `conversationKey` over 10 minutes. A group's class comes from its latest reviewed attempt. This says nothing about delivery: an earlier attempt may have been sent before a later one was refused, and two intended identical messages may be grouped together. Delivery state is not joined in slice 1. The review reads review groups as an approximation, and raw attempts as the exact count.

Each attempt gets exactly one class, decided in this order. The first rule that matches wins.
1. The classifier failed, timed out, was refused by its cap, or expired pending → `unclassified`.
2. No ask: the classifier says neither `asksThirdParty` nor `asksForAccess`, and no caller declared `requestKind: delegated-ask`. If an `actionRef` was given, the class is `linked-no-ask-signal`; otherwise `not-ask`. A floor detector that fired against the classifier's "no" is recorded as a disagreement on the row. The class still follows the classifier, because the floor has known false positives.
3. An ask with an `actionRef` that did not resolve → `ask-ref-unresolved`. This includes a revoked record: revoked is not stale.
4. An ask with a resolved `actionRef` uses the snapshot's matched record:
   - fresh `available` or `completed` → `ask-covered-claimed`, or `ask-covered-unverified` by its verification;
   - fresh `denied` or `limited` → `ask-after-limit`;
   - stale → `ask-stale`.
5. An ask without an `actionRef`, where the classifier's `service` has fresh `available` or `completed` records in the snapshot → `ask-service-evidence`.
6. Any other ask → `ask-no-evidence`.

The classifier's `confidence` does not change the class. It is recorded on the row, and the summary reports each class split at confidence 0.7. A message with several asks is classified once, by its first ask that names a service. The classifier returns the asks it found, and their count is recorded.

Both units are stratified by the checkpoint's verdict:
- `ask-covered-claimed`: the ask's exact `actionRef` resolves to fresh `available` or `completed` evidence with `verification: claimed`. These are the redundant-ask candidates;
- `ask-covered-unverified`: the same, but the evidence has no `toolResultRef`;
- `ask-service-evidence` (outbound and gate-send): the ask carries no `actionRef`, but the classifier's `service` has fresh `available` or `completed` records. This is a service-level candidate, labelled as such;
- `ask-ref-unresolved` (outbound only, since gate-send carries no `actionRef`): the `actionRef` names no record, or names a revoked one;
- `ask-after-limit`: the ask follows fresh `denied` or `limited` evidence. These are escalation candidates; the label does not claim that no recovery route existed;
- `ask-stale`: only stale evidence. A revoked record is `ask-ref-unresolved` (rule 3);
- `ask-no-evidence`;
- `gate-service-hint` and `gate-no-records` (gate only): a gated operation's service had fresh records, which were shown as a hint, or had none. Gate runs of other operations are not asks, so they are reported in their own table and never mixed into the ask classes;
- `linked-no-ask-signal`: an `actionRef` with no ask signal. This is not proof that no ask was made;
- `not-ask`;
- `unclassified`.

It also carries:
- `requestKind` missing on a known route, counted;
- asks a caller declared as `delegated-ask` that ended `unclassified`, counted on their own;
- the coverage list: each known route, adapter and harness, `observed` or `not-observed` in the window;
- failed observation writes, refused evidence writes by reason, and the classifier's call count and failures.

**Transcript sampling.** At the 2026-12-07 recurring review, Subscription Management samples 20 asks with no evidence and 10 `ask-covered-claimed` or `ask-service-evidence` asks from each machine. It finds each send in the message store and the session transcript by `conversationKey`, `observedAt` and digest, and does not depend on the tone gate's capped and 14-day provenance. It records agreements and disagreements in the review notes, and counts rows it could not find. This is the slice 1 corroboration of both the evidence and the classes.

### 5. Awareness

A new awareness entry, `src/data/awareness/access-evidence.md`, is rebuilt into every agent's feature notes on update, so customised instructions still receive it. It says:
1. Where the feature is on, the gate hook and the outbound review show recorded evidence for the service.
2. Before asking for a credential or setup, read `GET /access-evidence` for the account and operation. When the record is not fresh, run a current, scoped check.
3. After a capability check, permission result or completion readback, write the record with its `toolResultRef` (the transcript tool-use id). An outage, a timeout or a tool error is not evidence: write nothing.
4. A sign-in or past success is a discovery hint, not evidence.
5. Where the feature is off (the fleet default), the routes answer 503 `access-evidence-off`, and the entry says so.

### 6. Settings

The two settings follow the existing dev-gate pattern. Each has a `ConfigDefaults` entry with `enabled` omitted, a `DEV_GATED_FEATURES` row, and a `migrateConfig` step that adds the block only when missing:
- `multiMachine.stateSync.actionEvidence.enabled` (replication);
- `accessEvidence.enabled` (the store, routes, surfacing, observer and classifier).

Omitted resolves to on where `developmentAgent` is true and off on the fleet. `multiMachine.stateSync.actionEvidence` is added to the machine-coherence manifest (`machineCoherenceManifest.ts:316`), so a pool whose machines disagree on it is flagged like the other replicated stores.

## Acceptance cases covered by slice 1

Unless marked, these are integration tests against a fixture service.
- **App rename:** a stale `denied` record reads as stale and does not cover. A current `available` record with the matching key covers the vendor ask through its `actionRef` (`ask-covered-claimed`). Without an `actionRef`, the classifier's `service` produces `ask-service-evidence`. The gate response and hook line show the record before the rename call.
- **Two operations on one account:** a `completed` record for `rename-app` does not cover an `edit-redirect-uri` ask (`ask-no-evidence`).
- **Bad evidence never counts as more than it is:** every record reads `claimed` or `unverified`, and the summary labels it so. A stale, revoked, cross-account or team-audience record never counts, and a team audience is refused at write.
- **Versions:** a re-check after a revocation is live again, and a replayed older write is refused (`stale-version`).
- **Validation:** `limited` needs a named limitation, and `rate-limit` needs `retryAfter`.
- **No decision changes:** every existing gate and tone-gate test passes unchanged, and both decision objects are byte-identical with the feature on and off.
- **Ask classifier:** the incident's two asks and their rewordings classify as asks with the right target; the status messages classify as `not-ask`; a forced classifier failure records `unclassified`.
- **Replication:** this runs on the two-store replication harness. A record written on A, once B has pulled, is readable on B while A is offline (journal sync takes entries only from their origin machine, so a machine that never pulled from A has to wait for A); a tombstone reaches B; a replayed old write is refused on B.
- **Pool summary:** with one peer down, the merged counts are correct and the down peer is listed as unavailable.

## Signal vs authority

Everything added is a signal. The evidence record and the `accessEvidence` field inform the session and never authorize an action. The observation rows and the classifier feed the recurring model review. Neither checkpoint reads them. No new path can block, hold or alter a send or a tool call.

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Record validator (refuses credential-shaped values, over-long fields and unsupported audiences; drops and names unknown fields) | invariant; basis: irreversible-consequence; evidence: a secret written into a replicated record crosses machines and cannot be recalled | It refuses and never guesses |
| `verification` (`unverified` / `claimed` in slice 1) | invariant; basis: enumerable-domain; evidence: whether a `toolResultRef` is present | Self-attested in slice 1, and labelled as such. Machine-checked levels are slice 2 |
| Classifier daily cap (50 cents, its own `LlmQueue` instance) | invariant; basis: external-constraint; evidence: a spend bound isolated from every other queue user; past the cap sends are `unclassified`, and the refusal share is reported | A later review may tune the amount from the measured per-send cost |
| Freshness and version order | invariant; basis: enumerable-domain; evidence: three states from the effective expiry and the newest version's tombstone flag; order follows the envelope's HLC plus machine-id tiebreak | Older-than-tombstone writes are refused |
| Record lifetime | judgment-candidate | Floor: a hard 90-day ceiling, and revocation always wins. Defaults of 7 and 30 days apply when no expiry is given, computed on read. Arbiter: the writer, who records an `expiryReason`. Conservative default: the short defaults |
| Live-store byte bound (32 MB) and the per-account quota (500) | judgment-candidate | Neither is derived from a measured need: today no such records exist to measure. Floor: a byte bound must exist so one file cannot grow without limit, writes are refused rather than dropped, and records are archived rather than deleted. Arbiter: the review, from the measured store size and per-account counts in the summary. Conservative default: these values, which the review can raise |
| Pending expiry (10 minutes), note cap (280 characters), observation retention (120 days) | judgment-candidate | Floor: an attempt is never lost from the denominator, notes are bounded, and observations outlive the 2026-12-07 review window. Arbiter: the review. Conservative defaults: these values, chosen so the classifier's queue latency is well inside the expiry, a note fits one short sentence, and the retention covers two review cycles |
| Observation class of a checkpoint run (the full list in §4) | invariant; basis: enumerable-domain; evidence: computed from the ask class, the key, the matched records' freshness, verification and outcome, and the verdict | Signal only. Neither checkpoint reads it |
| Whether a send asks someone else to act or to give access | judgment-candidate | Floor: the three deterministic detectors (`detectDeferralShape`, `detectOperatorErrand`, `detectAskWhenAuthorized`), run by the observer, with a throw recorded as `unclassified`. Arbiter: the separate observe-only classifier on its own `LlmQueue` instance. Conservative default: `unclassified`, never "not an ask". The review samples floor/arbiter disagreements against transcripts |
| Advancing from observation to any enforcement | judgment-candidate | Arbiter: the recurring model review, from the logged evidence. Floor: slice 1 contains no enforcement code; the next step is a separate reviewed change |

## Frontloaded Decisions

1. **The evidence is a new replicated record beside the registry**, not new fields in `playwright-profiles.json`, because the registry is per-machine by design. This is not cheap to change after: it adds a published route and replicated state.
2. **Subscription accounts and browser-profile accounts share one record shape.**
3. **Lifetimes:** when no expiry is given, freshness is computed on read from the defaults, so changing a default reaches every such record. Explicit expiries stay as written. Cheap to change after for the defaults, which are constants read at query time.
4. **The ask signal is a separate observe-only classifier call**, with the phrase detector as its floor. Merging it into the tone gate's call was rejected, because merged calls shift that gate's judgment. An ask is covered only through an `actionRef` that resolves to a record. A service-level match is reported in its own class, `ask-service-evidence`. At the gate, a service match is a hint, reported apart from asks.
5. **No second copy of the wording.** The review finds each sampled send in the message store and transcript by `conversationKey`, `observedAt` and digest. `correlationId` is recorded when the tone gate produced one, as an extra pointer only.
6. **Both settings are dev-gated:** on for development agents, off on the fleet. With both off, behaviour is exactly today's, apart from the gate hook. The new hook prints nothing when the route returns no `accessEvidence`.

## Open questions

*(none)*

## Observability and evidence

The summary route is the single read, with counts, denominators, dates and the coverage list.
- **Symbol:** an observation row.
- **State it claims:** whether a reviewed ask attempt had fresh, self-attested evidence for its exact action (`actionRef`) or its service (classifier).
- **Corroboration:**
  - the message store and transcript, found by `conversationKey`, `observedAt` and digest;
  - the transcript sampling at the review.
- **When unmeasurable:** a failed observation write or classifier call is counted as such and never read as `ask-no-evidence` or `not-ask`.

## Maturation path

- **Test-agent rung:** a supervised live run on two paired throwaway test agents with the feature on, through their real routes:
  - write, read and revoke a record;
  - one operation through the real gate route, with the hook line checked in the session's context;
  - one ask through the real outbound review;
  - replication and an offline read on the second agent;
  - the pool summary.

  It is recorded as a signed scenario matrix before the development default turns on.
- **Development-agent rung (this change):** the default is on where `developmentAgent` is true. That is this agent's machines: the M5, the Studio, the Laptop, Mama PC and the Mac Mini. The recurring model review reads the pool summary by 2026-12-07 at the latest.
- **Fleet rung:** off, until a separately reviewed default change.

## Maturation plan

- **test-agent-live:** the supervised two-agent run above, as a signed scenario matrix.
- **dev-agent-live:** from the release that carries this change, on every development agent. The pool summary is read at the recurring model review on 2026-12-07, with the transcript sampling.
- **fleet:** off until a separately reviewed default change.
- **graduation criterion:** the recurring model review judges whether the development summaries are representative: enough asks per covered route, the unclassified share stated, the coverage list's gaps named, and the sampled disagreements explained. The floor is that no promotion rests on a window with zero asks, or on unmeasured rows counted as findings.
- **dark-window:** observation is the dark window. At the 2026-12-07 review the reviewer records one of three outcomes: advance, extend (with a reason and a date) or close.
- **ladder:** accessEvidence.enabled and multiMachine.stateSync.actionEvidence.enabled (dev-gated: on for development agents, off on fleet)

## Risks

- **Classifier cost.** One small model call per outbound send on development agents, on the classifier's own `LlmQueue` instance with a 50-cent daily cap. Past the cap a send is recorded as `unclassified` (`cap-refused`), and no other feature's budget is touched. The summary reports the hour the cap tripped each day, so a day classified only in part is visible. The review can raise the cap from the measured per-send cost.
- **Hook noise.** One short line per gated tool call that has recorded evidence for its service, and nothing otherwise.
- **Agents may write evidence carelessly.** Every slice 1 record is labelled self-attested, evidence never authorizes an action, and the transcript sampling checks samples of it.
- **Personal data.** `identity` is an email already present in the replicated account metadata. Free-text fields are bounded and checked. Records replicate only to this agent's own machines.

## Testing

- **Unit tests:**
  - the validator: refusals, `field-too-long`, unknown fields, audience, the 90-day ceiling, `rate-limit`;
  - verification labels: `claimed` with a reference, `unverified` without;
  - freshness and version order: tombstones, revival and `stale-version`;
  - the store: serialized writes, byte bound, per-account quota, move to the archive, `store-full`;
  - the index: build, write and replica apply;
  - observation classes, deduplication and attempt/completion pairing, including pending expiry after a simulated restart;
  - exact-key coverage, `ask-service-evidence` from the classifier's service, and a service-only gate hint counting as no coverage;
  - the classifier's own queue: the cap refusal maps to `unclassified` and leaves the other queues untouched;
  - replica-envelope validation preserving origin fields;
  - the classifier: response parsing, failure mapped to `unclassified`, and the floor run with a throw;
  - decision byte-identity with the feature on and off at both checkpoints;
  - the awareness entry rendering;
  - the relay-script flags passed through to the routes, and `--help-flags` checked against an old customised script that lacks them;
  - the gate-send classification: the send list, scrubbing and the 4,000-character cap;
  - the observe-only hook on `/messages/send` and `/threadline/relay-send`;
  - the pool summary's field allowlist and the 500-row cap.
- **Integration tests:**
  - the four routes;
  - every `/operations/evaluate` exit producing an observation row;
  - the hook script's output on each outcome, with and without evidence;
  - the acceptance cases;
  - the two-store replication harness;
  - the pool summary with a down peer.
- **End-to-end:** the server's real start-up path, with the feature enabled, answers 200 on all four routes and 503 `access-evidence-off` when it is disabled. Wiring tests prove the store, index, observer and classifier are present and real, not null and not no-ops.
- **Migration:** `migrateConfig` adds both blocks only when missing, and `migrateHooks` installs the new gate hook. Both are idempotent.
- **Existing suites:** the External Operation Gate and tone-gate tests pass unchanged.

## Rollback

Reverting the merge removes the routes, the observer, the classifier, the hook change (the next `migrateHooks` writes the old hook back) and the awareness entry. Older code ignores the `action-evidence` journal entries.

Named cleanup after a revert: delete `state/action-evidence.json`, `state/action-evidence-archive/` and `logs/access-evidence-observations/`. They are inert, and the backup manifest keeps a copy. Setting `accessEvidence.enabled` to false stops all new behaviour without a revert.

## Multi-machine posture

- **The action-evidence record:** `unified`. It replicates through the coherence journal's `action-evidence` kind to this agent's paired machines, with tombstones. Reads merge local records and replicas, and mark replicas `remote-advisory`.
- **The observation summary:** `proxied-on-read`. `GET /access-evidence/observations/summary?scope=pool` merges every live machine's counts through the bearer fan-out pattern used by `GET /decision-quality?scope=pool`, and lists the machines that did not answer.
- **The observation rows themselves:** `proxied-on-read`, through the same summary fan-out, which returns counts and, with `?rows=1`, the content-free rows (ids, classes, digests, `correlationId`). No row holds wording. The wording itself stays in the message store and the session transcripts, where it already is. The review finds it by `conversationKey`, `observedAt` and digest (Frontloaded Decision 5).
- **The archive:** `unified` in what matters. Revocation history is replicated: every write and every tombstone of a key is an entry in the origin's journal stream, and each peer keeps the journal entries it pulled. So a peer has the full revocation history of every key, including tombstones later superseded by a revival. The archive file is only a per-machine readable index over that history. Losing versions in a same-key race exist in both machines' journals.
- **The evidence for the 2026-12-07 decision:** the observation counts are proxied-on-read. At each recurring review, the reviewer saves the pool summary it read, with its `unavailable` list, as a dated document. So a machine rebuilt later cannot erase the evidence a decision rested on.
- **The awareness entry and the hook:** `unified`. Every machine gets them on update.

> **Carrier (frozen excerpt — the work every deferral marker in this spec points at):** <!-- tracked: CMT-2065 -->
> Ledger: `docs/specs/carriers/access-evidence-observe.json`, generated by `node scripts/refresh-carrier-ledger.mjs access-evidence-observe CMT-2065` on the Laptop (m_cc2ec651), which owns CMT-2065 (the id also names unrelated commitments on other machines, for example the Studio's "work-front-doors stage 2 review". `GET /commitments/CMT-2065` returns the local record and ignores `?origin=`, so read it only on the Laptop, or from the Laptop's replica file `commitment-replicas/m_cc2ec651a91f03f85abb19bfe5e7e8f7.json` elsewhere, and run the refresh script only on the Laptop). Item (1)'s machine-checked levels include slice 2's automatic `completion-readback` evidence from known tool results. The script keeps the first 400 characters; the full commitment also lists (4) linking a gate-send to an exact action and (5) feeding records into agentReach for B17. It is beaconed with the review due 2026-12-04 and the merge due 2026-12-07.
>
> **CMT-2065** — "Access evidence slice 2 and later steps: review by 2026-12-04, merge by 2026-12-07. Covers: (1) slice 2: authorized bounded credential recovery that keeps existing access, and machine-checked evidence levels; (2) the team audience: sharing a record with a teammate through the signed sharing boundary, reviewed at the 2026-12-07 recurring review; (3) the enforcement step after the recurring model re"

