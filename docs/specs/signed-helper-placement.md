---
title: "Helpers are placed on another machine by a signed command, not a shared token"
slug: "signed-helper-placement"
author: "echo (machine stewardship)"
tier: 2
parent-principle: "An Instar Agent Is Always a Multi-Machine Entity"
parent-principle-fit: "One agent's machines hold independent local API tokens by design. Work the agent places on its own machines must travel on the machine-to-machine identity the pool already trusts, so a machine with room is usable without copying one machine's token to another (Mini refused every placed helper, 2026-12-12)."
eli16-overview: "docs/specs/signed-helper-placement.eli16.md"
review-convergence: "2026-12-12T15:43:40.000Z"
review-iterations: 6
review-completed-at: "2026-12-12T15:43:40.000Z"
review-report: "docs/specs/reports/signed-helper-placement-convergence.md"
related-work-review-sha256: d01993fd1a6788c7e495f9aab4faeb427563d1a54947a276b8a8d37ef71d663a
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "codex-cli:gpt-6.2-astra timed out in both rounds; gemini not signed in"
single-run-completable: true
approved: true
approved-by: "echo (builder session echo-fb-st-mini-placement), the agent approving its own converged spec; not a constitution or protected-list change"
approved-via: "Identity review of the design 2026-12-12 02:26 PT; Chief decision 02:32 PT (Stewardship owns the change, Identity reviews, fixtures and a tree to Turns). The switch stays off; turning it on is a separate step in the spec."
frontloaded-decisions: 8
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Helpers are placed on another machine by a signed command, not a shared token

## Problem statement

Two routes place a topicless helper session on another machine of the same agent: `POST /sessions/spawn` with `placement: "auto"` (agent-sessions-placed-by-load §1b) and `POST /pool/heavy-work/spawn` (resource-aware-placement §6). Both forward the helper to the target's own `POST /sessions/spawn` with the ORIGIN machine's bearer token.

Machines of one agent hold independent local API bearers; that is expected (Identity, 2026-12-12). So the forward is refused wherever the tokens differ. The refusal is also recorded in the peer-wide bearer-failure registry (`peerAuthRefusals`), which both selectors read, so the machine leaves every placement decision. Observed on 2026-12-12: the Studio's signed session inventory of the Mini answered HTTP 200 over the mesh, while every placed helper to the Mini was refused, and eligible helpers accumulated on the Studio during its main verification runs.

Provisioning the Studio's bearer (or the recovery bearer) to the Mini is not a fix: there is no basis for it, and it would make one machine's token a pool-wide credential.

## What exists

- **MeshRpc** (`src/core/MeshRpc.ts`): a signed, recipient-bound envelope (Ed25519 signature over sender, recipient, command, epoch, nonce, timestamp), verified in five steps, then a per-verb authorization case, then the minimum-build fence, then the nonce is recorded and the handler runs.
- **Signed pool reads** (`session-transcript-pull`, `subscription-pool-pull`): reads that already need no shared token.
- **The durable placement store on the sender** (`AgentSessionPlacementStore`): a name handed to a peer is written `pending` before the send and stays read-only until resolved.
- **No typed placement or spawn verb** exists in the mesh verb set. `place` is the router's topic-session verb (router-only) and does not start a helper.

## Design

### 1. A new mesh verb: `helper-placement`

```
{ type: 'helper-placement', requestId, name, prompt, workWeight, framework?, model? }
```

- It carries only the fields the bearer forward already carried (`name`, `prompt`, `workWeight`, `framework`, `model`). Any other field is refused by name (`malformed`), never dropped: what was signed is what runs.
- `requestId` is minted by the origin (192 random bits, base64url) and is scoped to (origin, recipient).
- **The origin is the verified envelope sender.** No field names an origin.
- Authorization (`checkCommandRBAC`): its own case. Any registered active peer of this agent may ask; RBAC adds no role check, and says so. The handler is the gate.
- Fence class: `work`. It is never sent to a machine below the minimum build, as with `place`. (The fence does not stop a below-build machine from asking; such a machine is still a registered peer and the receiver's checks apply.)
- An older peer answers an unknown verb `claim-unauthorized` from its RBAC default: nothing starts there.

### 2. The receiver

`HelperPlacementReceiver` (`src/core/signedHelperPlacement.ts`), given the verified sender:

1. Refuses while the switch is off (`signed-placement-off`), on a malformed command, and while its ledger file is unreadable (`ledger-unreadable`). A new request (never a duplicate) is also refused when its origin has begun six new admissions in the last minute (`origin-rate-limited`): the spawn route's own limit of ten a minute is shared by every loopback caller, so one origin must not be able to use all of it.
2. Computes `payloadHash = sha256([origin, recipient, 'helper-placement', name, prompt, workWeight, framework, model])`.
3. Looks up the durable row for (origin, requestId) in `state/helper-placement-requests.json` (owner-only, atomic writes, written to disk BEFORE memory changes, at most 500 rows). A row is dropped only when the table is over its limit and the row is either settled and at least an hour old, or still `admitting` after 24 hours. The hour covers the sender's whole retry window; the 24 hours exist because nothing asks for an unsettled row again once the sender's forward call has ended, and without an age every unknown outcome would stay for good.
   - a row with another hash → `request-id-reused`, nothing starts;
   - a settled row (`started` or `refused`) → the recorded outcome, marked `duplicate: true`;
   - the same request being admitted right now in this process → both callers share the one outcome;
   - an `admitting` row with no admission in flight → **reconcile first**: read this machine's own session records for a session of that name begun inside the row's window, from 5 s before the row to 10 minutes after it (any status, so a helper that already finished counts; a same-name session from before the row, or from long after it, is someone else's). Found → the row settles `started` (`reconciled: true`) and nothing starts. Not found, and the row was begun by THIS process → `unconfirmed` (the earlier admission answered "unknown" and may still be starting; this process never admits it twice). Not found, and the row was begun by ANOTHER process (it died mid-admission) → admit once more, at most one re-admission per row.
   - no row → write the `admitting` row durably, then admit. If the row cannot be written, nothing is admitted: `ledger-write-failed`, a definite refusal.
4. **Admission is this machine's own `POST /sessions/spawn` over loopback**, with its own bearer and `X-Instar-Placed: 1`, bounded at 25 s (under the server's 30 s request timeout). The ordinary validation, rate limit, session cap, resource admission, framework and model checks therefore all apply, the helper is counted in `heavyPending` as before, and a placed request is never placed again (the header already means that). As on the bearer forward before it, that header also skips the receiver's own placement name lock and read-only check, which belong to the sending side.
5. Outcome: started → the row settles with the session id and tmux name; a definite refusal → the row settles `refused` with its code; unknown → the row stays `admitting`. Unknown includes a timeout, a dropped loopback, and a 408 from the request-timeout middleware (the spawn handler keeps running after that answer, so the helper may still start). A failure to write the outcome never changes the answer; the row stays `admitting` and a later retry reconciles it.
6. A re-admission that meets `session-exists`: if a session of that name began inside the row's window, the interrupted admission did start the helper and the row settles `started` (`reconciled: true`). If no record ties that session to the row, the answer is `unconfirmed` (`session-exists-not-attributed`): it may be the interrupted admission's helper or someone else's session, and a refusal would let the sender start a copy.

Answers are typed: `started` (session id, tmux name, `duplicate`, `reconciled`), `refused` (`code`, `duplicate`), `unconfirmed` (`detail`).

**Crash boundaries.** (a) Crash before the row: the retry is a first request. (b) Crash after the row, before the session started: no session record, the next process admits once. (c) Crash after the session started, before the outcome was recorded: the session record or the session-name check finds it; nothing starts again. (d) Crash after the outcome was recorded: the retry reads the record.

### 3. The sender

`forwardSignedPlacement` sends the command through the existing signed mesh send (the same seam the signed reads use; no token travels) and returns the outcome type both routes already handle (`started` / `refused` / `unconfirmed`):

- One request id for every attempt. No reply (timeout or transport error) → the same request is sent again, so the receiver answers what it already did. Two attempts of 12 s with a 2 s gap: 26 s at most, inside the 30 s request timeout of the route whose caller is waiting.
- The gap doubles on each further attempt when a caller asks for more than two.
- A TYPED mesh rejection (the dispatcher's own reason: signature, recipient, unknown sender, authorization, fence, no handler) on the FIRST answered attempt means the receiver admitted nothing: a definite refusal, not retried.
- A failure with no typed reason (a 408 from a timeout middleware, a bare 4xx, any 5xx) proves nothing about the handler and is treated as no reply.
- A mesh-level rejection that follows an attempt with no reply is `unconfirmed`, never a refusal: the unanswered attempt may have been admitted, and a refusal would let the caller start a second copy locally.
- No mesh address for the machine: nothing was sent, a definite refusal (`target-unreachable`).
- **There is no bearer hop on any outcome.**

Before the command leaves (Identity 06:35), the origin's placement store records the name as `pending` with the signed unresolved marker (`awaitingAuthenticatedOutcome`) in one durable write. A crash or restart while the send is in flight therefore leaves the name held exactly like an unproven answer: no list read makes it live, the window ends `unknown` (never `not-observed`, whose 24 h hold would release it), and only a receipt-authenticated outcome of the same request clears or removes it. The in-memory load reservation is not a restart guarantee; the durable marker is. Nothing sent (no mesh address) removes the entry as before.

Unconfirmed after every attempt falls into the existing sender behaviour: no local start, the name stays read-only, reconciliation reads, one attention item. The reconciliation read of the peer's session list uses the signed `session-transcript-pull` list while the switch is on (a truncated list counts as a failed read).

### 4. Capability selects transport; the receiver decides admission

- A machine advertises `seamlessnessFlags.signedHelperPlacement: true` in its capacity heartbeat exactly while its switch is on (the handler is always registered and refuses while off).
- While the SENDER's switch is on and it has a signing transport, both selectors (`decideAgentSessionPlacement`, `previewPlacement`) take a transport seam:
  - a peer that advertises the verb is a candidate, and the bearer-failure registry is not consulted for it (an unrelated refused bearer read cannot exclude a signed candidate);
  - a peer that does not advertise it is not a candidate (`no-signed-placement`): it stays unavailable for remote placement;
  - a capability read that throws counts as not advertised.
- The capability grants nothing. A forged or stale advert only causes a send that the receiver's envelope checks and admission then judge.
- Results are reported apart: the signed read (`via: signed` on pool reads), the bearer rejection (`refuses-this-machine-calls`, unchanged, switch off only), and signed placement (`placedVia: signed`, `no-signed-placement`, `mesh:<reason>`).

### 5. Switch and rollout

Two switches, read per machine and per request, both off unless set to exactly `true` (Identity activation ruling, 2026-12-12 03:46 PT):

- `multiMachine.placement.signedPlacement.send.enabled` — this machine may SEND a placed helper over the mesh. The routes, both selectors and the reconciliation read change only while it is on.
- `multiMachine.placement.signedPlacement.receive.enabled` — this machine may START a helper another machine asked for, and only when the verified envelope sender is listed in `receive.allowedOrigins` (machine ids) and the request's work weight is listed in `receive.allowedWorkWeights` (the placement scope). Empty lists authorize nothing. An unlisted origin is refused `origin-not-authorized` before anything is read or recorded; an unlisted weight is refused `scope-not-authorized` before the ledger. A machine advertises `signedHelperPlacement` only when receiving is on and both lists are non-empty; the advert selects transport and authorizes nothing.

Both defaults (`enabled: false`, empty lists) are written in the config defaults, and both switches are classified in `DARK_GATE_EXCLUSIONS` as action-bearing, so they are off on development agents too. Turning one on never turns on the other. Live placement rows in `logs/agent-session-placement.jsonl` carry `transport: signed` or `bearer`, so the ladder counts signed hand-offs apart. With sending off, both routes, both selectors and the reconciliation read are what they were; with receiving off, the verb is refused.

**Receiver-local authority.** The receiver's admission ledger (`state/helper-placement-requests.json`) is authority only for admissions on the machine that wrote it and grants no cross-host permission. It is stamped with that machine's id; a ledger stamped with another machine's id, or with none (a restored or synced copy), is never read as this machine's outcomes: the receiver refuses (`ledger-unreadable`, `ledger-of-another-machine`) until a person moves the file aside. The request id binds origin, recipient, operation and the normalized accepted payload on that row.

**No local launch on an unsigned answer (SEC-114).** Mesh answers are unsigned, so with sending on, no peer answer starts the helper on the origin. Only "the mesh holds no address for that machine, nothing was sent" lets the helper start locally. The heavy-work route never starts a placed helper locally on any peer answer.

**The name and reservation are released only on an authenticated terminal outcome of the same request** (Identity ruling, 2026-12-12 05:14 PT). The receiver signs every terminal answer it gives (started or refused) with its own mesh key: a receipt naming the verified origin, the recipient, the request id, the hash of the normalized accepted payload, the status, the refusal code or session id, and `ledger` (whether its admission ledger records that outcome under the request id). The origin computes every bound field itself and checks the signature against the recipient's REGISTERED signing key (`getSigningPublicKeyPem`); a receipt for any other origin, recipient, request id or payload, signed by another key, edited, or riding on an answer with a different status, authenticates nothing. A refusal made before the ledger row (`ledger: false`: switch off, origin not listed, scope, rate limit, full or unreadable ledger) is final only when it answers the first copy of the request that reached the receiver; after an unanswered attempt an earlier copy could still arrive and be admitted, so it is treated as unsigned. A recorded refusal (`ledger: true`) answers every later copy of the request the same way, so it is final whenever it arrives.

With sending on:
- an authenticated refusal → `409 placementOutcome: "refused"`; the origin's placement entry is removed and the load reservation released.
- an unsigned refusal (including every typed mesh rejection, which the dispatcher answers and the receiver never signs), a timeout or an ambiguous answer → the name stays held in the origin's placement store (`pending`, marked `awaitingAuthenticatedOutcome`) and the load reservation is kept (it expires on its own after three minutes, as for a timeout). The origin asks the same peer once more under the SAME request id inside the request, then reads the signed session list, then answers `202 unconfirmed` (`detail: refusal-not-authenticated:<code>` for a refusal). The pool tick then asks the same request id again at most once a minute for the ten-minute reconciliation window. Only an outcome whose receipt verifies for this request is terminal (Identity 2026-12-12 05:44): an authenticated start makes the entry live (no session-list read follows in that tick, since the list can lag the spawn); an authenticated refusal releases it (`session-exists` included: a signed `session-exists` proves this request started nothing, so it is a refusal like any other); anything else changes nothing. On the initial answer and on every same-id answer, an apparent start whose receipt is wrong or absent, and an unsigned `session-exists`, are pending: no 201, no `409 session-exists`, the name and reservation stay held, the unproven session id and tmux name are not recorded, and the 202 says `detail: start-not-authenticated` (or `refusal-not-authenticated:session-exists`). A signed session list that shows the name running is not this request's receipt: the entry stays `pending` (the tick keeps re-asking), the request answers 202, and a later request for the held name answers 202 unconfirmed, never `409 session-exists`. An unsigned session-list read never moves a held entry to gone. The heavy-work route treats an unproven start the same way: one same-id re-ask, then `504 target-unconfirmed` (`detail: start-not-authenticated`) with the reservation kept. A start is authenticated only for the session id its receipt signed. A refusal while the receiver is admitting that request (in flight, or its row records anything but refused) is never signed, and an answered `unconfirmed` attempt makes a later pre-ledger refusal non-final. The re-ask stops with the window, because an admission much later would surprise the person the attention item has told. A held entry that never received an authenticated outcome ends the window `unknown`, never `not-observed` (whose 24-hour hold would release the name without proof), raises the one existing attention item, and stays held. The re-ask lives in memory only: the prompt is never written to the store, and the receiver matches a re-ask by the hash of the whole payload, so a re-ask cannot be rebuilt from the store. After an origin restart the durable entry keeps `pending` and `awaitingAuthenticatedOutcome`, and reconciliation is read-only and safe: no re-ask is sent; a signed list read showing the name keeps it `pending`, never live and never "session exists"; a `not-running` read never frees it; the window ends `unknown` with the one attention item; every new request for the name answers 202 unconfirmed and sends nothing; nothing starts locally. The receiver's own ledger still holds the outcome, which a person reads before starting the work under a new name.
- the heavy-work route has no name store: it asks the same request id once more, answers `502 refused` and releases the reservation only for an authenticated refusal, and otherwise answers `504 unconfirmed` with "do not retry" and keeps the reservation.

Rollout (ladder entry `multiMachine.placement.signedPlacement`):
1. Fixtures green: wrong recipient, unauthorized sender, envelope replay, exact duplicate, reuse with changed fields, capacity refusal, lost reply, crash during admission on both sides of the started-but-not-recorded boundary.
2. Identity reviews the crash/retry and lost-reply fixture results.
3. One booked, low-weight placement between two machines of the development agent's pool, the receiver isolated from other work, the existing load floor satisfied, and the identity reviewer observing: the returned session id is found in the signed session inventory, and exactly one session started on the receiver. (First instance: Studio to Mini, booked through the test-machine schedule.)
4. The switch goes on for the development agent's pool, then the fleet rung of the ladder.

Merging this change alters no authority: the verb is refused on every machine until that machine's switch is set.

**The trade-off of turning it on, stated plainly.** Today a machine can start a session on another only with that machine's own API token, so a lost or misbehaving machine cannot start work elsewhere. With receiving on, each origin the receiver lists can start a helper with any prompt, within the listed work weights, on the strength of its mesh identity. That is the purpose (it is how a pool shares work without sharing tokens), and it is also a wider reach for a compromised listed machine. Identity ruled (03:46 PT) that sending and receiving are separate switches with explicit receiver authorization, and that Justin's explicit approval through the Chief is required before cross-machine helper execution is enabled. Prompts travel to the peer's mesh address inside the signed envelope, as placed prompts already travelled to the peer's API address.

Rollback: set the switch off (or remove it) and restart; nothing persists that needs repair. The ledger file is inert while off.

## Maturation plan

- **test-agent-live:** the fixtures in `tests/integration/signed-helper-placement-mesh.test.ts` are the two-machine exercise (two HTTP servers with different tokens, real dispatcher and client) and run on the test machine before any live use. No throwaway-agent rung is added: the verb's risk is a duplicate or unwanted session, which the fixtures and the one booked placement below cover.
- **dev-agent-live:** on the development agent's pool after the identity reviewer has read the crash/retry and lost-reply fixture results: one booked, isolated, low-weight placement (rollout step 3), then the switch on for that pool. Driver: Machine stewardship.
- **fleet:** the switch stays off on the fleet until the maturation-board review below.
- **graduation criterion:** on the development agent's pool, 50 signed placements with zero duplicate sessions (each placed name checked on every pool machine's session list) and every `unconfirmed` outcome reconciled to started or not-started without a person; judged by the maturation board from `logs/agent-session-placement.jsonl`.
- **dark-window:** off at release. If the booked placement has not happened by 2026-12-19, or 50 placements by 2027-01-09, the ladder entry records why and a new date.
- **ladder:** multiMachine.placement.signedPlacement

## Not changed

- Local Verify, the quota-pacing spread watcher's caller-local bearer read (`GET /quota-pacing?scope=local`), and the generic account-view fetch path's legacy bearer branch are separate readers and are untouched here.
- Topic-bound and option-carrying spawns still never travel (`travelBlocker`).
- Mesh answers in general are still unsigned (SEC-114); this change signs only the placement verb's own terminal answers (section 5). A forged refusal can no longer free the helper name or start a local copy: an unsigned refusal holds the name until the receiver's signed receipt for that request arrives. Someone able to forge answers on the path can still make the sender believe a helper started (a start keeps the name held either way; the rollout check reads the signed session inventory, whose answer is also unsigned), and can keep a name held (`unknown`, one attention item) by suppressing every signed answer. Signing all mesh answers remains SEC-114's work.

## Accepted limits

- **A held name can stay held.** If no authenticated outcome arrives in the ten-minute window (a receiver without the signing build, a dispatcher rejection, answers suppressed on the path, an origin restart that dropped the in-memory re-ask, or an origin crash while the send was still in flight), the name stays `unknown` with the one existing attention item until a person checks the receiver and starts the work under a new name. Chosen because releasing a name on an unproven answer is the duplicate-start path Identity ruled out. The load reservation is an in-process counter that expires after three minutes whatever happens; holding it longer would keep a machine looking busier than it is.

- **Reconciliation is by session name and start time.** A different session of the same name begun on the receiver after the row and before the retry would be reported as this request's helper (`reconciled: true` marks every such answer). The name is chosen by the sender and held read-only in its store for the whole hand-off, and the spawn route refuses a second live session of one name, so the collision needs a second caller using the same name on the receiver in that window.
- **One re-admission per row.** A receiver that dies mid-admission twice for one request answers `unconfirmed` from then on; the sender's existing reconciliation and attention item take over. Chosen over more tries because each try is a chance of a duplicate.
- **500 rows and six admissions a minute per origin are sized, not measured.** 500 rows is about two orders of magnitude above the session caps in force (a machine admits tens of sessions an hour at most); a full table refuses instead of forgetting, and unsettled rows age out after a day. Both are constants in one file and the ladder's first rung reports the observed counts.
- **A busy receiver's session list can exceed the signed read's size limit.** The reconciliation read treats a truncated list as a failed read, so an unconfirmed hand-off to a machine with a very long session list would stay unconfirmed until the attention item is handled. Not seen at today's list sizes; the first rung records the list size of each reconciliation.

## Multi-machine posture

- The capability advert (`seamlessnessFlags.signedHelperPlacement`): unified. It rides the existing capacity heartbeat that every machine already sends and reads, and is carried forward on light beats like the other flags.
- The receiver's request ledger (`state/helper-placement-requests.json`): machine-local.
  machine-local-justification: hardware-bound-resource
  A row records what THIS machine's own server process admitted into THIS machine's own tmux session table. The sessions it names exist only on this hardware, and reconciliation reads this machine's own session records. A copy on another machine could not be acted on, and replicating it would let a second machine answer "started" for a session it does not run.
- The sender's placement store (`state/agent-session-placements.json`, existing): unchanged, machine-local as shipped by agent-sessions-placed-by-load.
- No user-facing notice is added. The one existing attention item for an unconfirmed hand-off is raised by the sending machine only, as before.
- No URL is generated.

## Tests

- Unit `tests/unit/signed-helper-placement.test.ts` (Identity 05:14 additions): the receiver signs recorded refusals and starts; a receipt for another origin, recipient, request id or payload, a forged or edited receipt, or one on a different status authenticates nothing; unconfirmed answers and receivers without a signer sign nothing; a pre-ledger refusal is `ledger: false` and is not final after an unanswered attempt; unsigned initial refusal keeps the name and reservation and answers 202; retry fixtures: forged refusal while the receiver started it (the tick's same-id re-ask takes the signed start, one session), unsigned refusal then the receiver's signed recorded refusal (only then released), a signed refusal of another request releases nothing, no authenticated outcome in the window ends `unknown` and stays held. Also: command shape, hash binding, ledger (the one-hour and one-day keeps, write failure), every receiver branch above (including the 408, the per-origin limit and the session it cannot attribute), the sender (same id on every attempt, growing gap, untyped failure and rejection after silence are unconfirmed, the default timing fits the route), both selectors with the seam.
- Integration `tests/integration/signed-helper-placement-mesh.test.ts`: two HTTP servers with different tokens, real dispatcher and client: wrong recipient, unauthorized sender, envelope replay, duplicate, lost reply, capacity refusal, switch off / older peer, and `POST /pool/heavy-work/spawn` sending only by the signed verb and only to an advertising peer.
- E2E `tests/e2e/signed-helper-placement-alive.test.ts`: real AgentServer; a signed placement reaches the machine's own spawn route over loopback and is recorded; production wiring; awareness and ladder entries.

## Decision points touched

| Decision point | Classification | Notes |
| --- | --- | --- |
| Mesh authorization case for `helper-placement` (any registered active peer may ask) | invariant; basis: enumerable-domain; evidence: the registered-peer set is the closed list of this agent's own machines, and the envelope checks already decide membership. Membership is all this case decides; whether every member should hold this reach is the switch's question (Rollout, the trade-off paragraph) | The handler, not RBAC, decides whether anything starts. |
| Receiver: exact duplicate answers the record; same id with other fields is refused | invariant; basis: irreversible-consequence; evidence: a second start of the same helper repeats its external effects (commits, messages, spend), which cannot be undone | Compared by hash of origin, recipient, operation and normalized fields. |
| Receiver: an interrupted admission is re-admitted at most once, and only when another process began it and no session record exists | invariant; basis: irreversible-consequence; evidence: admitting again while the first admission may still be starting creates a duplicate session; a dead process cannot still be starting one | A third try answers `unconfirmed`. |
| Receiver: whether the helper may start (cap, load, memory, framework) | judgment-candidate | Not decided here. Passed whole to the machine's existing admission in `POST /sessions/spawn`; this change adds no rule to it. Floor: refuse (nothing starts). Arbiter: the existing admission. |
| Selector: a peer that does not advertise the verb is not a candidate while sending is on | invariant; basis: enumerable-domain; evidence: the flag is advertised or it is not; an absent, stale or unreadable advert is treated as not advertised, so the only error is work staying local | Transport selection only. |
| Selector: the bearer-failure registry is not consulted for a signed candidate | invariant; basis: enumerable-domain; evidence: the registry records refusals of a credential this transport does not use | Off the switch, the registry decides as before. |
| Sender: two attempts of 12 s under one request id, then `unconfirmed` | invariant; basis: external-constraint; evidence: the HTTP caller of the spawn route is cut off by the 30 s request timeout; two attempts of 12 s with a 2 s gap end at 26 s, and the receiver's own admission is bounded at 25 s under the same timeout on its side | Every attempt is an exact duplicate, so the count affects only how long the caller waits. |
| Receiver ledger: 500 rows; dropped only when settled and an hour old, or unsettled and a day old; refuse when full | invariant; basis: external-constraint; evidence: the file is rewritten whole on each change, so its size must be bounded; the sender repeats a request id only inside one forward call of under a minute, so a row older than an hour (settled) or a day (unsettled) can no longer be asked for | A dropped row costs only its duplicate answer. |
| Receiver: six new admissions a minute per origin | invariant; basis: external-constraint; evidence: the spawn route's limiter allows ten a minute per caller address and every loopback admission shares one address with this machine's own spawns | Duplicates are not counted. |
| Receiver: a 408 from its own admission, and a same-name session it cannot tie to the row, are `unconfirmed` | invariant; basis: irreversible-consequence; evidence: in both cases a helper may be running; answering refused lets the sender start a second copy, which cannot be undone | The sender's existing reconciliation and attention item take over. |

## Frontloaded Decisions

1. **Two switches, sending and receiving, both off by default, and explicit receiver authorization** (Identity activation ruling, 2026-12-12 03:46 PT, superseding the earlier one-switch choice). A receiver accepts only origins and work weights it lists; empty lists accept nothing.
2. **No bearer fallback, including for peers that have not updated.** While the switch is on, a peer without the verb gets no placed helpers. Chosen because a fallback is exactly the path that fails today and would reintroduce a token-sharing reason.
3. **Admission by loopback to the machine's own spawn route**, not a direct call into the session manager. Chosen so every present and future check on that route (the spawn cap in PRs 4125/4138 included) applies with no second copy to keep in step.
4. **The existing `X-Instar-Placed: 1` header marks the loopback call**, so a placed request is never placed again and is logged as `forwarded`.
5. **An unreadable ledger refuses placements until restart** instead of starting empty, because an empty ledger has forgotten what it admitted.
6. **Ships off, with a ladder entry**; the switches are turned on by Machine stewardship only after the Identity review, one booked isolated placement, and Justin's explicit approval through the Chief.
7. **No local launch on any peer answer but "nothing was sent"** (SEC-114, Identity 03:46): a refusal, timeout or ambiguous answer is reconciled under the same request id.
8. **Release only on an authenticated terminal outcome** (Identity ruling 05:14): the receiver signs a receipt bound to origin, recipient, request id and payload hash; the origin keeps the name and reservation on any unsigned answer and keeps asking the same request id through the reconciliation window. Chosen over a new outcome-query verb because the existing verb already answers a recorded outcome for a repeated request, and over storing the prompt for later re-asks because a placement store with prompts in it is a new secret-bearing file.

## Open questions

*(none)*

## Related work

```related-work-json
{
  "observedAt": "2026-12-12T11:03:03Z",
  "paths": [
    "src/core/MeshRpc.ts",
    "src/core/meshVerbFenceClass.ts",
    "src/core/heavyWorkPlacement.ts",
    "src/core/agentSessionPlacement.ts",
    "src/server/routes.ts",
    "src/commands/server.ts"
  ],
  "keywords": [
    "placement",
    "helper",
    "mesh verb",
    "signed",
    "bearer",
    "peer auth refusal",
    "sessions/spawn"
  ],
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the Studio (33 projects), filtered on placement, signed and bearer.",
      "locator": "repo:docs/specs/agent-sessions-placed-by-load.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "project machine-stewardship",
          "decision": "extend",
          "reason": "This change is that project's own work: it owns helper placement and assigned this build."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "grep of docs/specs for helper-placement, signed placement, placement over the mesh, typed spawn; a by-meaning search (GET /semantic/search) for placing a helper without a shared token, which returned only the 2026-12-12 agreement this spec implements; plus the three specs the changed code cites.",
      "locator": "repo:docs/specs",
      "matchCount": 3,
      "matches": [
        {
          "ref": "docs/specs/agent-sessions-placed-by-load.md",
          "decision": "extend",
          "reason": "Its hand-off (durable sender store, never a second copy, 202 unconfirmed) is kept; only the transport of the hand-off changes while the new switch is on."
        },
        {
          "ref": "docs/specs/resource-aware-placement.md",
          "decision": "extend",
          "reason": "POST /pool/heavy-work/spawn keeps its outcomes; a peer target is reached by the signed verb while the switch is on."
        },
        {
          "ref": "docs/specs/native-conversation-any-machine-access.md",
          "decision": "reuse",
          "reason": "The signed session-list read and the mesh send seam it added are reused as they are."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state open (200), by title and by changed path.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3832",
          "decision": "set-aside",
          "reason": "Places topic-bound new work by machine; a different path from topicless helpers. It edits agentSessionPlacement.ts and routes.ts and was last updated 2026-11-25, so whichever lands second rebases."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4125",
          "decision": "set-aside",
          "reason": "Host-wide spawn cap inside the spawn route. Admission here calls that same route, so the cap applies to a signed placement with no change on either side."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4138",
          "decision": "set-aside",
          "reason": "Second part of the spawn cap; same reasoning as 4125."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged since 2026-11-28 (300), by title.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Apr+is%3Amerged",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4579",
          "decision": "extend",
          "reason": "Its bearer-refusal registry stays the rule while the switch is off. While on, a peer that advertises the signed verb is judged on that transport and the registry is not consulted for it."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives on the Studio (2879 rows), filtered on placement, signed and bearer.",
      "locator": "repo:docs/specs/resource-aware-placement.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "feedback-efbc8fc0-54bb-4678-93d8-7bf61e37a640 (placement picks a machine the requester cannot reach; hand-off returns 202 unconfirmed)",
          "decision": "extend",
          "reason": "Same failure seen from the caller. Under signed placement a machine that cannot take the verb is not a candidate, and a refused envelope is a definite refusal, not a 202."
        }
      ]
    }
  }
}
```
