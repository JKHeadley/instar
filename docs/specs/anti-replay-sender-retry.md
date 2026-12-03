---
title: "Retry once after an out-of-order anti-replay refusal: Spec"
slug: "anti-replay-sender-retry"
author: "echo"
parent-principle: "Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions"
eli16-overview: "anti-replay-sender-retry.eli16.md"
status: "approved"
approved: true
approved-by: "echo, 2026-11-29 09:58 PT: own spec, not a constitution or protected-list amendment; approved after reading the convergence report (6 rounds, internal reviewers found no design problem in revisions 4 and 7, the round 6 cross-model points taken in revision 8, one residual risk recorded with its reasoning). Scope per CoS f72179a2 and eac227b5; Identity and Security Levels reviews the PR."
tier: 2
lessons-engaged:
  - "Signal vs Authority: the receiver's anti-replay check keeps its full authority. The sender acts only on a refusal the receiver itself signed, and the retry is a new request the receiver judges from scratch."
  - "P20 Verify the State, Not Its Symbol: a 403 body is a symbol anyone on the path can forge. The state the retry depends on (this exact attempt was refused before any handler ran, and can never run later) is proven by a receiver signature bound to the attempt's nonce and body hash, plus the receiver marking that nonce used."
  - "2026-05-31 shared-counter fix (machineAuth.ts note): per-channel counters collided on the receiver's per-machine watermark, so every signed channel moved onto one process-global counter. That fixed collisions between channels inside one process, but not reordering in flight, and not a second process (the instar machine CLI) seeding its own counter. This spec closes both."
review-convergence: "2026-11-29T17:56:58.708Z"
review-iterations: 6
review-completed-at: "2026-11-29T17:56:58.708Z"
review-report: "docs/specs/reports/anti-replay-sender-retry-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 8
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Retry once after an out-of-order anti-replay refusal

## 1. Problem

Every machine-to-machine request between Echo's machines is signed. The signature covers a sequence number drawn from one process-wide counter (`nextMachineAuthSequence`, `src/server/machineAuth.ts:303`), seeded from `Date.now()` at process start and then increased by one per request. For each sending machine, the receiver keeps in memory the highest sequence it has accepted. `NonceStore.check` (`src/core/NonceStore.ts:146`) refuses any request whose sequence is not above it, with this message:

> `Anti-replay check failed: Sequence 1795964977145 <= last seen 1795964977151 from m_9a4a…`

Two ways a valid request gets refused:

1. **Reordering in flight.** A machine often has several signed requests in flight at once, sometimes over different routes (LAN, Tailscale, the tunnel). Examples are lease broadcasts and the hedged lease ropes, live-tail pushes, reply markers, message relays, session-generation checks and desktop keepalives. When a later-numbered request arrives first, the earlier one is refused with HTTP 403.
2. **A second process with its own counter.** The `instar machine` CLI runs in a separate process. It seeds its counter from the current time, while the server's counter has fallen behind the clock (one step per request since boot; the Studio's was about 54 minutes behind this morning). One CLI handoff lifts the receiver's high mark about 3.24 million sequence steps above the server's counter (54 minutes in milliseconds). The old allocator advances one step per request, so the server's sends stay refused until it has sent that many requests or restarts.

In both cases the refusal happens in `machineAuthMiddleware`, which every machine route mounts before its handler (`machineRoutes.ts:245` onward), so the refused request never ran. Several senders treat the 403 as final; others only recover on a later cycle.

Evidence from the M5's `.instar/security.jsonl` (`replay_detected` events):

- 1,337 on 2026-11-27, and about 20 to 35 per hour per sending machine since, from all four peers.
- 2026-11-29 08:23:28 PT: a generation-bound message from Studio Turns to an M5 session ended HTTP 403. The M5 logged the matching refusal at 08:23:31 (`Sequence 1795964977145 <= last seen 1795964977151`, from the Studio), and the message was lost.
- The rate did not change when bound sends were switched on (CMT-081), so this is not a regression from that rollout.

## 2. Design

### 2.1 Sequence numbers never fall behind the clock

`nextMachineAuthSequence()` returns `max(Date.now(), previous + 1)`. Every process on a machine then issues sequences close to the current time, so the CLI and the server no longer drift an hour apart.

That alone does not guarantee a retry clears the receiver: another process can briefly run ahead (ten sends in one millisecond), and a clock that ran fast and was then corrected keeps an older process's numbers high while a new process starts at the real time. So the retry does not rely on the shared counter.

**Per-destination floors.** The signed refusal carries the receiver's high mark for this sender (`lastSeen`, §2.4). That value is learned for that one destination only: the process keeps `peerFloor[machineId]`, and every request signed for that peer (the retry and later sends) uses `max(nextMachineAuthSequence(), peerFloor[machineId] + 1)`, then records the value issued as that peer's new floor. The shared counter is never raised by a peer's value, so one peer's high mark, honest or not, cannot change what any other peer sees. A peer that reports an absurd `lastSeen` can only make this machine's requests to that same peer use larger numbers, which is no worse than that peer refusing them outright. `lastSeen` must be a safe integer with `lastSeen + 1 < Number.MAX_SAFE_INTEGER - 2^32`; otherwise there is no retry and the event is recorded as `lastseen-out-of-range`. The floor lives in memory and is lost on restart, where the clock-based counter takes over again. It also expires 10 minutes after it was learned, unless a new verified refusal from that peer renews it. Otherwise, after the receiver restarts and forgets a high mark that came from a skewed clock, this process's floor would keep re-raising that mark and keep the CLI's clock-based sends to that peer refused for longer than today. When a floor learned from a skewed clock expires, the next send to that peer may fall below numbers already sent and be refused once; the signed refusal sets the floor again and the retry passes. That costs at most about one extra refusal per peer every 10 minutes, and only while the receiver keeps its old high mark.

What this does not remove: `lastSeen` is a snapshot taken at the moment of refusal, so another request from this machine that was already in flight can still land first and advance the high mark before the retry arrives. Two allocators can also issue the same value in the same millisecond, and the later one is refused (and then retried above the signed high mark). The expected fall in refusals is a rollout hypothesis that the records in §2.7 test, not a guarantee.

- It is still strictly increasing within a process.
- It never goes backwards when the clock is adjusted, because `previous + 1` wins.
- Past values stay valid on receivers: the new values are at or above wall-clock milliseconds, and every existing counter was seeded at or below that.

This is a sender-only change. It does not touch what any receiver accepts.

### 2.2 One shared helper

A new exported function in `src/server/machineAuth.ts`:

```ts
signedMachineFetch(input: {
  url: string;
  selfMachineId: string;
  signingKeyPem: string;
  expectedPeer: { machineId: string; publicKeyPem: string };
  // Called once per attempt, before signing. Returns the body object to send
  // (or undefined for an empty body). Most callers return a fixed object; the
  // relay queue runs resignForAttempt here, because its envelope carries a
  // per-attempt timestamp and envelope signature.
  build: () => { body: unknown };     // never undefined; an empty body is {}
  init?: Omit<RequestInit, 'body' | 'method'>;  // extra headers, signal, redirect
  fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
  attemptTimeoutMs?: number;          // the whole call's budget across both attempts, combined with init.signal
  mayRetry?: () => boolean;           // checked just before the retry is sent
}): Promise<{ response: Response; headers: SignedHeaders; retried: boolean }>
```

- **POST only.** Every migrated fetch sender uses POST (inventory, §2.5), so the helper always sends POST with a JSON body and does not accept a method. The WebSocket upgrade, the one GET, goes through its own dial (§2.5 row 13).
- **There is no empty body.** Express 4 gives a bodyless request `req.body = {}`, which the receiver hashes as `"{}"`; a sender hashing `""` would fail its signature and count as key evidence against itself (`onSignatureInvalid`). So `build` always returns a body, and senders with nothing to send return `{}`, which is what they send today.
- **Caller-specific rules have hooks.** `attemptTimeoutMs` is the whole call's budget, combined with the caller's signal through `AbortSignal.any`. The retry gets only what is left, and is skipped (recorded `skipped-aborted`, detail `budget`) when less than a quarter of the budget remains, so a caller's own timeout (a lease TTL horizon, a P19 brake) is never stretched. (Revision 9, after the final-tree review on 2026-11-29: revision 8 gave each attempt its own full timeout, which could take a lease renewal to almost twice `requestTimeoutMs`, past the self-suspend horizon.) `mayRetry` is checked after the refusal verifies and just before the retry is sent; the lease hedge stops a retry through its abort signal, which fires once a winner confirms (§2.6).
- **The helper signs every attempt itself.** It serializes the body once with `JSON.stringify`, sends exactly those bytes, and signs over the same string. The receiver hashes `JSON.stringify(req.body)` after parsing (`machineAuth.ts:177`); re-stringifying `JSON.stringify` output reproduces it byte for byte, so both hashes agree.
- **It returns the headers actually sent** on the attempt that produced the response. Two callers check the reply against the request nonce from those headers: `readPeerMessageGeneration` (`verifyRelayAnswer(…, headers['X-Nonce'], …)`) and `CrossMachineRelayQueue` (`const reqNonce = headers['X-Nonce']`). The lease and identity callers bind to a nonce inside the body (`reqNonce`, `requestNonce`), which the retry sends unchanged.
- **The peer key comes from the caller, on every call.** Most callers already hold it: the relay queue (`peerKey`), the generation check (`peerPublicKeyPem`), the lease transport (`peer.publicKeyPem`). The others read it from the machine registry they already use to address the peer, including the CLI, which reads the registry file from disk. The WebSocket relay is the one sender that does not know its peer today; §2.5 row 13 adds that. There is no module-global key state.

### 2.3 When it retries

Exactly one retry, only when all of these hold:

1. The response status is 403.
2. The response carries a valid **signed sequence refusal** (§2.4) from `expectedPeer.machineId`, naming this attempt's sender, nonce, body hash and sequence.
3. The caller's abort signal (`init.signal`) has not fired, and `mayRetry()`, if given, returns true. That covers per-call timeouts, the shared rope budget in `readPeerMessageGeneration`, and the lease hedge (§2.6).

The helper does not parse the body to decide; the signature is the evidence. It prepares the retry first: it calls `build()` again and signs from scratch. Only when that succeeds does it cancel the refused response's body (freeing the socket) and send the retry. If preparing the retry throws, the helper returns the original refused response untouched, with `retried: false`, and records `retry-prepare-failed`; the caller's existing failure path runs. The retry is signed with a fresh nonce, a fresh timestamp and a sequence above that peer's floor (§2.1).

It never retries on anything else:

- `Nonce already seen` or `Timestamp outside …` refusals (these carry no signature);
- the middleware's other 403s (`Machine not authorized`, `Machine public key not found`, `Invalid signature`, `Signature verification failed`, `binding-mismatch`);
- a route handler's 403;
- a refusal whose header is missing, names another machine, fails verification, or names another nonce, body hash or sequence;
- any other status, or a network error.

Callers keep their existing handling for all of those. If the retry is refused again, its response is returned as is and the caller's existing failure path runs. There is no loop.

### 2.4 The signed sequence refusal (receiver)

A plain 403 body can be forged by anyone on the path, and over the plain-HTTP LAN rope that is a real possibility. A sender that retried on a forged refusal of a request that had in fact run could make a non-idempotent handler (a handoff step, a relay) run twice. So the retry needs proof from the receiver, and the receiver must make sure the refused attempt can never run later.

**`NonceStore.validate` returns a typed reason.** The result gains `code: 'timestamp' | 'nonce' | 'sequence'` beside the existing `reason` string (which is unchanged), so the receiver branches on the code, not on text.

**On a `sequence` refusal, the receiver:**

1. **Marks the refused nonce as used.** It adds the nonce to the store and persists it with `persistNonce`, exactly as an accepted nonce is. On this path the receiver opens the nonce file for appending, writes the entry, calls `fs.fsyncSync` on that descriptor and closes it, so the record is on disk, not only handed to the operating system, before the refusal is signed. Refusals are rare (about 1,300 a day on the M5); the flush's latency and the event-loop delay it causes are measured in the throwaway-agent drill (maturation plan) rather than assumed. If any of these calls throws, the receiver sends the refusal unsigned, so the sender does not retry.

   The guarantee, stated exactly: the refused nonce survives a server process restart, because it is flushed before the refusal is signed. Against an operating-system crash or power loss it is durable until the next prune: on macOS, libuv's `fsync` issues `fcntl(F_FULLFSYNC)` (seen in a native sample of the M5 server, 2026-11-29 14:02), and `prune()` compacts the file crash-safely (revision 9, from the Identity review: the survivors go to a new file that is fsynced, then renamed over the old one, and the directory is fsynced; a failure at any step keeps the old file whole). Before revision 9 the compaction truncated and rewrote the file in place, a live gap on main since February that could lose unexpired accepted nonces in a crash. Timing still covers what remains: a machine restarting from a crash or power loss takes far longer than the 60 seconds in which a held copy stays valid, so that copy is then refused on its timestamp. A request is valid while its timestamp is within 30 seconds of the receiver's clock in either direction, so a copy stamped 30 seconds ahead stays valid for up to 60 seconds after it first arrives; the nonce is kept 60 seconds from arrival and pruned only every 5 minutes, which covers that.

   **A startup grace period.** Accepted nonces are written as today, without a flush. If a host crashed and came back quickly, it could forget a recently accepted nonce whose handler already ran. Ordinary traffic would then refill its high mark for that sender, and a held copy of the executed request could earn a signed sequence refusal, which the sender could take as permission to retry. So the receiver signs no sequence refusal until two conditions both hold: 60 seconds of monotonic uptime have passed, and its wall clock reads at least 60 seconds past the latest time it can find recorded before the restart. That latest time is the larger of the newest entry in the surviving nonce file (each entry is stamped with the receiver's wall clock when written) and the process's own start time. The wall-clock condition covers a clock set backwards across the restart: a request accepted before the crash cannot pass the timestamp check once the wall clock is 60 seconds past the newest pre-restart record, counted in both directions (30 + 30 seconds). During the grace period the refusal is sent unsigned and the sender does not retry, exactly as today; the receiver records each such refusal as `sequence-refusal-unsigned-grace` in `logs/machine-auth-retries.jsonl`, so it is not mistaken on the sender's side for a forgery. This covers a process restart and a host crash alike, and it needs no change to how accepted nonces are written.

2. **Signs the refusal.** It adds the header `X-Machine-Auth-Sequence-Refusal: <receiverMachineId>.<signature>`, signed with the receiver's machine key over the domain-separated message `instar-machine-auth-sequence-refusal-v1|<receiverMachineId>|<senderMachineId>|<refusedNonce>|<bodyHash>|<refusedSequence>|<lastSeen>`, and a second header `X-Machine-Auth-Last-Seen: <lastSeen>` carries the high mark in the clear. The signing key is `localSigningKeyPem`, falling back to `identityManager.loadSigningKey()` as the other signers do; with no key at all the refusal goes unsigned. The domain prefix keeps it from verifying as a request, a mesh ack, a relay answer or a binding-mismatch rejection.

Both steps happen only on the sequence branch, which runs after the request's own signature has verified (`machineAuth.ts:186`). So the receiver never acts as a signing oracle: it signs only for an authentic request from that sender that it refused unexecuted. The same applies to the v2 binding branch's sequence refusal (`machineAuth.ts:219-223`), so no refusal of that kind is ever sent unsigned. No production sender sends v2 today.

**Why a replay of an accepted request cannot unlock a retry.** `NonceStore.check` tests the nonce before the sequence (`NonceStore.ts:139-147`). An accepted request's nonce is persisted before its handler runs and kept beyond the timestamp window. So a replay of an accepted request always gets the unsigned `Nonce already seen` refusal, never a signed sequence refusal. Tests pin both the check order and the retention bound (§3).

**On the sender**, the helper verifies the header with `expectedPeer.publicKeyPem` and requires its machine-id prefix to equal `expectedPeer.machineId`. It never looks a key up by the id in the header. The signed fields must match this attempt: its own machine id, nonce, body hash and sequence. The `lastSeen` value is used only if it verifies under the same signature.

What changes on the receiver, exactly:

- **The response:** one header on a refusal it already sends.
- **Stricter, never looser:** the refused nonce is recorded as used, so the receiver refuses that exact attempt again later. It accepts no request it would refuse today.

### 2.5 Every sender moves onto the helper

| # | Sender | Path | Today on a sequence refusal | After |
|---|---|---|---|---|
| 1, 2 | `IdentityPropagationTransport` (re-announce ack, recovery-root establish) | `/api/identity/reannounce/ack`, `/api/identity/recovery-root/establish` | `pending`, tried again on a later cycle | retried at once |
| 3 | `HandoffWireTransport.post` | `/api/handoff/{begin,ack,yield}` | final failure; no timeout at all | retried once, still with no timeout. Adding one would create an unknown outcome (a step committed on the receiver while the sender gives up), which this change does not take on |
| 4 | `HttpLeaseTransport` mesh attempt | `/api/lease`, `/api/lease/pull` | unconfirmed; the hedge fires the other ropes | retried inside the attempt (§2.6) |
| 5 | `HttpLeaseTransport.legacyDial` | `/api/lease`, `/api/lease/pull` | unconfirmed | retried once |
| 6 | `ReplyMarkerTransport` | `/api/message-marker` | failure logged | retried once |
| 7 | `HttpLiveTailTransport` | `/api/live-tail` | failure logged | retried once; the encrypted payload is reused |
| 8, 9 | `AgentServer` document and team-access pullers, via `poolPeerFetch` | `/api/documents/rows`, `/api/team-access/rows`, `/push`, `/switch-on` | thrown, tried next tick; a team push result is ignored | retried once; `fetchImpl` is `(_, init) => poolPeerFetch(rec, peer, route, init)` and `expectedPeer` is that peer |
| 10, 11, 12 | desktop setup, availability and operator calls, via `fetchDesktopPeerOverRopes` | `/api/desktop/*` | thrown ("refused by the target") | the whole rope walk becomes the helper's `fetchImpl` (adapted to return its `.response`), so one signature still covers every rope (a misjudged connect failure is still caught by the receiver's nonce check), and only a signed refusal re-signs. The walk takes an absolute `deadlineAt` that the caller computes once from `budgetMs`, and the helper's combined signal as `o.signal`, so the retry gets only the remaining budget |
| 14, 15 | `instar machine` CLI handoff | `/api/handoff/challenge`, `/api/handoff/request` | the CLI exits with an error | retried once; the peer key comes from the registry file the CLI already reads |
| 16 | recovery-channel pull in `server.ts` | `/api/identity/recovery-channel/pull` | false, tried again later | retried once |
| 17 | `ObservedEndpointTracker.dialBack` | `/api/lease/pull` | false | retried once |
| 18 | `readPeerMessageGeneration` | `/api/messages/session-generation` | next rope, re-signed; with one rope the check fails | retried on the same rope first, within the shared budget |
| 19 | `CrossMachineRelayQueue` | `/api/messages/relay-machine…` | next address; after the last, `unreachable` | `build` runs `resignForAttempt`; retried on the same address first |
| 20 | `MessageRouter.relayToMachine` | relay-machine path | false, then the git-sync outbound queue | retried once |
| 13 | `DesktopMeshStreamRelay` (WebSocket upgrade to `/desktop-stream`) | WS upgrade | the browser gets 502 and its viewer reconnects | retried once with the same ticket. The target checks the ticket only in `DesktopStreamManager.admit` (`DesktopStreamManager.ts:60`), which a refused upgrade never reaches; the front's copy was consumed when the browser arrived (`WebSocketManager.ts:183`). On `unexpected-response` 403 with a verified signed refusal (the upgrade collector passes headers through), the relay redials once with fresh headers above that peer's floor while the browser socket waits. Before redialing it removes the first target's `error` and `close` listeners (which would otherwise answer the browser 502), destroys the refused upgrade request, and points `pendingEntry.target` at the new socket so `closeRequest` cancels the redial. The redial's `handshakeTimeout` is whatever remains of the original 5 seconds. It uses the exported `verifySequenceRefusal` and `signRequestFor` (the per-destination signer, so the redial lands above that target's floor), because a WebSocket dial is not a fetch. The relay does not know its target today, so `DesktopMeshBroker.consumeTicket` also returns the request row's `machineId`, and the relay is given a peer-key lookup over the machine registry; that id keys the peer floor and that key verifies the refusal. |

Each migrated sender keeps its existing failure handling for every non-retried outcome.

**No bypass.** `signRequest` stays exported, because the package re-exports it publicly (`src/index.ts:313`) and 17 test files sign real requests with it; removing a published export needs its own major-version decision. It is marked `@deprecated` for callers. A unit test scans every file under `src/` for the whole-word token `signRequest` and fails unless the file is `machineAuth.ts` itself or `index.ts` (the public re-export). A second scan allows the per-destination signer `signRequestFor` only in `machineAuth.ts` and `DesktopMeshStreamRelay.ts` (the WebSocket dial), so it cannot become a second way around the retry. A whole-word match catches static, aliased, destructured-dynamic (`const { signRequest } = await import(...)`) and namespace-dynamic (`machineAuthMod.signRequest(...)`) uses, re-exports, and imports through the package entry, while leaving the relay queue's `signRequestHeaders` dependency name alone. Fixtures cover each form.

`MessageRouter`'s `machineSequence++`, the transports' `nextSequence()` and the CLI's literals were already ignored by `signRequest`. Their call sites go away with the migration.

### 2.6 The lease hedge

The hedged lease attempt fires the remaining ropes to the same peer after `hedgeDelayMs`, each separately signed. Those parallel requests are themselves a source of reordering. Inside a hedge attempt, the attempt passes the hedge controller's signal as `init.signal`. The hedge's `finish()` aborts that controller synchronously as soon as a rope wins (`HttpLeaseTransport.ts:570-575`), so the helper's signal check just before dispatch already skips the retry once there is a winner; `mayRetry` is not needed here. A rope refused after a winner exists is recorded as neutral, as today. "Nothing executes twice" holds per request: each signed request runs at most once. The logical lease operation may already run once per rope today, which lease folding absorbs (it is idempotent by epoch and nonce). The retry does not add a new case.


Late confirmation: the transport reports a renewal that lands after its attempt window through `onLateConfirm`, judged as `now - sentAt <= requestTimeoutMs`. A retried attempt shares the first attempt's budget, so it ends within `requestTimeoutMs` of the first send and the window needs no widening; a retried confirmation is adopted through the hedge's `finish(true)` like any other.

The receiver signs refusals with `localSigningKeyPem` when it is wired, else with the machine's own key from `identityManager.loadSigningKey()`. A key that cannot be read leaves the refusal unsigned (no retry, today's behavior).
### 2.7 Records

Both sides write to a per-machine log file, `logs/machine-auth-retries.jsonl`. Each line carries the time, the peer, the path, an event and a correlation id: the first 16 hex characters of `sha256(refused nonce)`.

- **Sender events:**
  - `refusal-verified`: a signed sequence refusal arrived and verified; it is followed by exactly one of `retried`, `lastseen-out-of-range`, `skipped-aborted` or `retry-prepare-failed`;
  - `retried`, followed by exactly one terminal event: `retry-accepted` (a 2xx), `retry-refused` (any other answer, with its status and, for a second sequence refusal, `second-sequence-refusal`), or `retry-error` (a timeout, abort or network error, with its kind);
  - `unsigned-refusal`: a 403 with the sequence wording but no valid signature;
  - `skipped-aborted`: the signal fired (including a hedge winner) or `mayRetry` returned false;
  - `lastseen-out-of-range`: a verified refusal whose high mark was not a safe integer within the bound in §2.1.
- **Receiver events:** `sequence-refusal-signed`, with the same correlation id. The receiver's existing `replay_detected` entry in `security.jsonl` also gains the correlation id and the refused sequence, so each retry can be matched to its refusal across machines.

For message relays, both sender lines carry the message id. The receiving machine's relay record for that message id (`GET /messages/<id>` on that machine) is the delivery evidence.

Post-Mortem and Stewardship already read other machines' log files through the signed pool read. There is no new route.

## 3. Tests

- **Helper, unit:**
  - a fake fetch returns a signed sequence refusal once, then 200: the helper retries once with a new nonce and a higher sequence, cancels the refused body, and returns the second attempt's headers;
  - no retry for: a refusal signed by the wrong key; a header naming another machine; a signature over another nonce, body hash or sequence; a refusal replayed from an earlier attempt; a binding-mismatch signature presented as a sequence refusal (domain separation); an unsigned sequence body; each other 403 and status. Each is logged under its event;
  - a second signed refusal is returned without a third attempt;
  - an aborted signal stops the retry;
  - the body is sent and hashed as one `JSON.stringify` string, checked with a body whose formatting would change on re-serialization.
- **Receiver, unit:**
  - the header appears only on the sequence branch, including the v2 branch, and never on the timestamp, nonce or other 403 branches;
  - the refused nonce is persisted, and a replay of the refused attempt after a simulated restart (a new `NonceStore` over the same directory) is refused as `Nonce already seen`;
  - `NonceStore.check` tests the nonce before the sequence, and `nonceMaxAgeMs` is at least twice `timestampWindowMs`, so an accepted request's replay can never get a signed sequence refusal;
  - an accepted request replayed within the window gets the unsigned nonce refusal.
- **Sequence source, unit:** `nextMachineAuthSequence` returns at least `Date.now()` and is strictly increasing, including when the clock is stepped backwards. With a fixed clock, two independent allocators where one bursts ten sequences: the other's first attempt is refused, and its retry, placed at `lastSeen + 1`, is accepted. An unsafe `lastSeen` gets no retry.
- **Receiver persistence failure, unit:** when `persistNonce` throws, the refusal goes out unsigned and the sender does not retry.
- **Per-destination floor, unit:** two peers and two sender processes with a fixed clock. Peer A reports a large but valid `lastSeen`; the retry to A clears it, the shared counter is unchanged, and a concurrent send to peer B from either process is accepted. A `lastSeen` at the safe-integer bound gets no retry and the event sequence is `refusal-verified`, then `lastseen-out-of-range`.
- **Receiver flush, unit:** the refusal is signed only after the append and the `fsyncSync` both return; a throw from either sends it unsigned.
- **Retry preparation failure, unit:** a `build()` that succeeds once and throws on its second call returns the original refused response with its body still readable, `retried: false`, and a `retry-prepare-failed` record.
- **Startup grace, unit:** with independently controlled wall and monotonic clocks, a sequence refusal in the first 60 seconds after the store starts goes out unsigned even after ordinary traffic has refilled the high mark; at 60 seconds of uptime it is signed only if the wall clock is also 60 seconds past the newest pre-restart nonce entry; with the wall clock set back an hour, it stays unsigned until the wall clock passes that point. A recovery case: an accepted nonce is lost (store file truncated), ordinary traffic resumes, and a held copy of the executed request receives no signed refusal within the grace period and is refused on its timestamp afterwards.
- **POST only, unit:** the helper sends POST with the JSON body through real `fetch` against a local server.
- **Hooks, unit:** a hedge winner appearing between refusal verification and dispatch stops the retry; the retry gets only what is left of `attemptTimeoutMs` and is skipped under a quarter of it; a hanging retry is cut at the call's budget; the caller's signal still cancels both.
- **Empty body, unit:** `{ body: {} }` is sent and signed as `"{}"` and accepted by a real receiver.
- **WebSocket stream, unit:** a signed refusal on the upgrade leads to one redial with the same ticket and fresh headers, with the remaining handshake time and no 502 sent from the first socket's teardown; closing the browser during the redial cancels it; an unsigned refusal leads to today's 502.
- **Desktop budget, unit:** a retry through the rope walk gets only the remaining part of `budgetMs`.
- **Floor expiry, unit:** a peer floor not renewed within 10 minutes is dropped, and the next send to that peer uses the shared counter.
- **Two routes, integration (CoS f72179a2):** a real receiver (`machineAuthMiddleware` on an HTTP server) and a sender with two routes. Request A (lower sequence) is held on route 1 while request B (higher sequence) completes on route 2. A is then released and refused, signed, by the real receiver. With the helper, A is retried, accepted, and its handler runs exactly once. Without the helper (the old path), A fails. A replay of A's original bytes is refused as `Nonce already seen`.
- **Every migrated sender, unit:** one assertion per sender that a signed sequence refusal is retried, and one that a non-sequence 403 still takes that sender's old path. The relay queue also checks that `verifyRelayAnswer` uses the retry's nonce. The lease hedge also checks that a winner during the retry's flight is recorded as neutral.
- **No bypass, unit:** the token scan in §2.5, with fixtures for static, aliased, destructured-dynamic and namespace-dynamic uses, a re-export, and an import through the package entry.

## 4. Rollout and observation

The retry and the sequence change ship on, with no switch. The retry only adds one attempt after a refusal that already means failure, and only on the receiver's signed word. The sequence change only keeps sender numbers near the clock.

After release, the M5 and the Studio compare three things:

- **`replay_detected` counts:** the hypothesis is that refusals caused by accumulated counter drift fall. Fleet counts measure the combined outcome, including same-millisecond collisions that remain possible; the CLI handoff drill is the observation that isolates the drift case.
- **Sender `refusal-verified` against `retry-accepted` events:** most verified refusals should be followed by an accepted retry.
- **Sequence refusals per signed request**, per sender and receiver: the receiver's `replay_detected` entries split by reason code, against the number of signed requests it authenticated. This separates a change in refusal frequency from a change in traffic.
- **Message relays:** each retried relay should reach `delivered` on the receiving machine.

## Decision points touched

| decision point | classification | detail |
|---|---|---|
| Sender retries after a refusal | invariant; basis: enumerable-domain; evidence: the retry fires only on a receiver signature bound to this attempt's sender, nonce, body hash and sequence, which the receiver issues only for an authenticated request it refused before any handler ran and whose nonce it then recorded as used | one retry, fresh signature |
| Receiver signs a sequence refusal | invariant; basis: enumerable-domain; evidence: the typed `code: 'sequence'` branch, after the request signature verified; domain-separated message | new response header only |
| Receiver records a refused nonce as used | invariant; basis: irreversible-consequence; evidence: without it a held refused attempt could run after a receiver restart alongside its retry; it only refuses more | stricter, never looser |
| Startup grace for signed refusals | invariant; basis: irreversible-consequence; evidence: an accepted nonce lost in a fast host crash must never earn a signed refusal; 60 s covers the timestamp window in both directions | unsigned (today's behavior) for 60 s after start |
| Sequence source | invariant; basis: enumerable-domain; evidence: the shared counter `max(now, previous + 1)` is strictly increasing and stays near the clock across processes; a peer's signed high mark only sets that peer's own floor | sender only |
| Number of retries | invariant; basis: irreversible-consequence; evidence: one retry bounds the extra load at one request per refusal. The retry is placed above the receiver's signed high mark, so a second refusal needs a newer request from the same machine to land during the retry's flight. A per-caller retry budget would put load judgment in 20 places; the records in §2.7 measure whether a second retry would ever have helped | one |
| Key used to verify a refusal | invariant; basis: irreversible-consequence; evidence: the caller's `expectedPeer` key, the same trust root the caller already uses for that peer's acks; never the id named in the header | no new trust |
| Receiver acceptance otherwise | invariant; basis: irreversible-consequence; evidence: unchanged by this spec | not modified |

## Multi-machine posture

- **The retry, the signed refusal and the sequence source: unified.** They run the same way on every machine, against every peer.
- **The retry records: machine-local by nature, not a feature surface.** Each machine logs its own sends and refusals; the signed pool read already proxies those files for cross-machine reading.
- **Mixed pool.**
  - The retry needs the signed refusal, so it takes effect only against upgraded receivers. Against an older receiver the sender behaves exactly as today.
  - Older senders ignore the new header.
  - The sequence change helps against any receiver.
  - Echo's machines upgrade together, so the fix is complete once the pool runs the release.

## Frontloaded Decisions

0. **The refused nonce is flushed to disk before the refusal is signed**, so it survives a process restart and a host crash (§2.4). Accepted nonces are unchanged. Decided.
1. **Sender-side retry; no relaxation of what the receiver accepts.** Widening the receiver would be a security relaxation that needs Justin's yes (CoS f72179a2). The receiver's two changes are a signed header on an existing refusal and recording the refused nonce, which makes it stricter. Both are needed for the retry to be safe. Identity and Security Levels reviews them as owner of machine authentication. Decided.
2. **Exactly one retry, on the signed sequence refusal only.** One retry is a load bound: at most one extra request per refusal. The retry's number is placed above the receiver's signed high mark, so it clears everything the receiver had already seen. A second refusal needs yet another newer request to land first during the retry's flight. Residual loss is possible, and the records in §2.7 measure it. Several callers already fall back (the next rope, the next cycle, the outbound queue); some (the handoff, the CLI) do not, and the records show whether that matters. Decided.
3. **Every fetch sender moves onto the helper, enforced by the import scan. `signRequest` stays exported and deprecated.** Removing a published export is a separate major-version decision. Decided.
4. **The shared sequence source changes to `max(now, previous + 1)`. A peer's signed high mark sets a floor for that peer only.** Decided.
7. **The handoff keeps its current no-timeout behavior;** only the retry is added. Decided.
5. **The WebSocket stream upgrade gets the same single retry, with the same ticket (§2.5 row 13).** Decided.
6. **Everything ships on, with no switch.** Decided.

## Open questions

*(none)*

## Maturation plan

- **dark-window:** none. The changes are bounded fixes on a path that already fails.
- **test-agent-live:** the two-route integration test against a real receiver, plus one throwaway-agent pair with an injected delay on one route. The user-channel case runs on that pair: a message from a session on one agent to a session on the other, through the real `/messages/send` path, with the delay forcing a sequence refusal. The message must reach the receiving session (relay record `delivered`, injected) before release. The pair also runs one CLI handoff followed by server sends: the server's sends to that peer must succeed (first attempt or retry) without waiting for the old counter to catch up, with first-attempt refusals reported separately from final outcomes. The drill also records the receiver's `fsyncSync` latency and the event-loop delay during a burst of refusals.
- **dev-agent-live:** Echo's machines from release. Read the records after 24 hours.
- **graduation criterion:** over 24 hours on development agents, every one of these holds:
  - every `refusal-verified` event is followed by exactly one of `retried`, `lastseen-out-of-range`, `skipped-aborted` or `retry-prepare-failed`, and `lastseen-out-of-range` stays at zero between Echo's own machines;
  - `retry-accepted` is at least 95 percent of `retried`;
  - each counted retry matches a receiver `sequence-refusal-signed` line by correlation id;
  - every retried message relay reaches `delivered` on its receiving machine, read from that machine's relay record.

  Zero `refusal-verified` events count as unmeasured, not as success. A retry that fails and later succeeds on another rope is counted as recovered by that rope.
- **fleet:** at release.
- **ladder:** not applicable: bounded fixes with no switch and no dark phase, so there is nothing to graduate through.

## 5. Applicability, alternatives and sunset

- **Receiver window (option a).** Accept a sequence below the high mark when the nonce is unseen and the timestamp is fresh. Rejected: it widens what the receiver accepts, which needs the operator's approval.
- **Per-route or per-path counters.** The 2026-05-31 fix moved every channel onto one counter precisely because separate counters collided on the receiver's single per-machine watermark.
- **Serializing all signed sends.** This would remove reordering, but one slow peer or route would stall heartbeats and lease broadcasts behind it.
- **Excluding the WebSocket stream upgrade.** Round 1's design. Rejected in round 2: the target's ticket is checked only after machine auth, so a same-ticket retry is safe.
- **Retrying on the unsigned refusal text.** This was round 1's design. Rejected because a forged refusal could make a request that ran run twice.
- **Sunset:** none. These are permanent fixes.

## 6. Readers and handoffs

- Identity and Security Levels reviews the PR as owner of machine authentication (CoS f72179a2). The receiver's two changes in §2.4 are called out in the PR body for it.
- Machine Stewardship and Studio Turns reported the losses and get the record file paths after release.
