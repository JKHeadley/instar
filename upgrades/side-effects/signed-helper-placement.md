# Side-Effects Review — Helpers are placed on another machine by a signed command, not a shared token

**Version / slug:** `signed-helper-placement`
**Date:** `2026-12-12`
**Author:** `echo (builder session echo-fb-st-mini-placement; corrections by successor builders echo-fb-st-mini-placement2 and echo-fb-st-mini-placement3, wiring extraction by echo-fb-st-placement-wiring, for Machine stewardship)`
**Second-pass reviewer:** `pending: Identity (echo-identity-and-security-levels)`
**Change class:** Change class: capability — ladder: dark: multiMachine.placement.signedPlacement

## Summary of the change

Adds a signed mesh verb, `helper-placement`, that starts one topicless helper session on another machine of the same agent without the sending machine's API token. New module `src/core/signedHelperPlacement.ts` holds the command shape, the receiver (durable request ledger, duplicate and crash handling) and the sender (same request id on every try). `src/core/MeshRpc.ts` and `src/core/meshVerbFenceClass.ts` register the verb. `src/core/heavyWorkPlacement.ts` and `src/core/agentSessionPlacement.ts` take a transport seam in their selectors. `src/server/routes.ts` sends by the signed verb on both placement routes while the switch is on. `src/commands/signedPlacementBootWiring.ts` builds the receiver on first use (admission is this machine's own `POST /sessions/spawn` over loopback); `src/commands/server.ts` calls it, registers the verb handler and the capability advert. `src/config/ConfigDefaults.ts` and `src/core/devGatedFeatures.ts` add the default-off switch and its exclusion row; `src/data/feature-ladders.json` adds the ladder entry; `src/core/types.ts` adds the advert flag. Awareness entry, spec, plain-language overview, upgrade note and three test files are included.

**Corrections in this tree (Identity activation ruling, 2026-12-12 03:46 PT; baseline fixture-screen-only tree 08c26465):**
- The single switch is split: `multiMachine.placement.signedPlacement.send.enabled` (read only by the origin's routes) and `multiMachine.placement.signedPlacement.receive.enabled` (read only by the receiver and its advert). Both default `false`; both are action-bearing `DARK_GATE_EXCLUSIONS` rows; the retired `signedPlacement.enabled` key turns nothing on.
- The receiver explicitly authorizes the verified envelope sender (`receive.allowedOrigins`, machine ids) and the placement scope (`receive.allowedWorkWeights`). Empty lists authorize nothing. An unlisted origin is refused `origin-not-authorized` before the command is parsed or any row written; an unlisted weight is refused `scope-not-authorized` before the ledger. The policy is read per request. The advert is on only with receiving on and both lists non-empty.
- Receiver-local authority: the ledger file is stamped with its machine id and every row carries `recipient`. A ledger stamped for another machine (or unstamped) is never read as this machine's outcomes and is not overwritten; the receiver refuses `ledger-unreadable` / `ledger-of-another-machine`.
- SEC-114 on the origin: with sending on, a peer refusal (handler refusal or typed mesh rejection) answers `409 placementOutcome: "refused"` and never starts the helper locally; an unconfirmed hand-off is first reconciled by asking the same peer once more under the SAME request id (`afterUnanswered`: a rejection on that ask is never read as a refusal), then by the signed session list, then `202 unconfirmed`. Only "no mesh address, nothing was sent" (`'no-address'`) starts it locally. The heavy-work route never starts a placed helper locally.

**Correction in this tree (Identity follow-up, 2026-12-12 05:14 PT; current-base tree 0325ff52):**
- The receiver signs every terminal answer (started, refused) with its own mesh key: a receipt bound to the verified origin, the recipient, the request id, the hash of the normalized payload, the status, the code or session id, and whether its ledger records the outcome (`ledger`). New: `PlacementReceipt`, `placementReceiptCanonical`, `verifyPlacementReceipt`, receiver dep `signReceipt` (wired in `src/commands/server.ts` with the machine's mesh signing key).
- The origin verifies a receipt against the recipient's REGISTERED signing key and its own computed fields (`forwardSignedPlacement({ receipts })`, wired in `src/server/routes.ts`), and marks the outcome `authenticated`. A pre-ledger refusal (`ledger: false`) after an unanswered attempt is not authenticated (an earlier copy may still arrive).
- With sending on, only an authenticated refusal frees the helper name and the load reservation. An unsigned refusal (including every typed mesh rejection) is held exactly like an unknown outcome: the store entry stays `pending` with `awaitingAuthenticatedOutcome`, the reservation is kept, the same request id is asked once more in the request and then by the pool tick at most once a minute through the ten-minute window; the window ends `unknown` (never `not-observed`) and the name stays held. The heavy-work route asks the same id once more and answers `504 unconfirmed` (reservation kept) unless the refusal is authenticated.
- After the round-3 review: a settled same-id answer ends that tick (no lagging session-list read can mark a fresh start gone); an unproven start is never freed by an unsigned list read; the receiver signs no refusal while that request is in flight or its row records anything but refused; an answered `unconfirmed` attempt makes a later pre-ledger refusal non-final; a start is authenticated only for the session id its receipt signed.

**Correction in this tree (Identity, 2026-12-12 05:44 PT; screen-only tree 0ee9b28b):**
- An apparent start whose receipt is wrong or absent, and an unsigned `session-exists`, are pending on BOTH the initial answer and every same-request-id answer (`placeLive`, `applySameIdAnswer` in `src/core/agentSessionPlacement.ts`): no `201` success, no `409 session-exists`, name and reservation kept, no local start, the unproven session id and tmux name not recorded; the 202 says `detail: start-not-authenticated` (or `refusal-not-authenticated:session-exists`). The same-id re-ask continues from the pool tick.
- A signed `session-exists` with a valid receipt is an authenticated refusal of this request (it proves this request started nothing): name and reservation released, `409 placementOutcome: "refused"`, `peerCode: "session-exists"`. The bearer path keeps its `409 exists-on-peer`.
- A session list showing the name running is not a receipt: a held entry stays `pending` (`recordRead`), the request answers 202, and a later request for the held name answers 202 unconfirmed, never `409 session-exists` (`boundAnswer`).
- Heavy-work route (`src/server/routes.ts`): an unproven start gets one same-id re-ask, then `504 target-unconfirmed` (`detail: start-not-authenticated`) with the reservation kept; only an authenticated start answers `201`.
- Restart: documented in code (`sameIdReconcilers` comment) and spec section 5. The durable entry keeps `pending` + `awaitingAuthenticatedOutcome`; the in-memory re-ask is gone and cannot be rebuilt (the prompt is never stored and the receiver matches by full-payload hash), so reconciliation after a restart is read-only: list reads never make it live, gone or "exists", the window ends `unknown` with one attention item, and every new request for the name answers 202 and sends nothing.

**Composition correction (Turns 08:43 PT, boundary 08:49 PT; base main 255adb62):**
- v6 composed with the persistMeta car failed TS2563 in `src/commands/server.ts` (the startup function is at the compiler's control-flow limit). The receiver factory v6 added inside that function (about 40 lines) moved, unchanged, into its own module `src/commands/signedPlacementBootWiring.ts` (`signedPlacementReceiverOnFirstUse`). server.ts keeps one call at the same point with the same dependencies (`config`, `meshSelfId`, `meshIdMgr`, `state`), so the receiver is still built on first use and every refusal path, default and authorization is unchanged. The advert key, the verb handler line and the `NO_MESH_ADDRESS` sender-adapter line stay in server.ts as in v6. No persistMeta or other boot logic is touched; Version Compatibility's envelope lines are untouched. The e2e wiring check now reads the module.

Both switches are off everywhere; off, behaviour is unchanged.

## Decision-point inventory

- `checkCommandRBAC` case `helper-placement` (`src/core/MeshRpc.ts`) — add — any registered active peer may ask; the handler decides.
- `HelperPlacementReceiver.handle` (`src/core/signedHelperPlacement.ts`) — add — receiving switch, origin authorization, scope authorization, ledger-of-another-machine, duplicate, reuse, crash re-admission, per-origin limit, ledger-full and ledger-write refusals.
- `AgentSessionPlacementService.placeLive` (`src/core/agentSessionPlacement.ts`) — modify — with `transport: 'signed'`, an authenticated refusal is answered refused and releases the name; an unsigned refusal or unconfirmed hand-off keeps the name and reservation and is reconciled under the same request id (in the request, then by the tick through the window). Bearer transport unchanged.
- `AgentSessionPlacementService.tickOne` — modify — re-asks the same request id for a held signed entry before the session-list read; a held entry ends its window `unknown`, and an `unknown` held entry never turns `not-observed`.
- `verifyPlacementReceipt` / `forwardSignedPlacement` (`src/core/signedHelperPlacement.ts`) — add — what counts as an authenticated terminal outcome of one request.
- `POST /pool/heavy-work/spawn` (`src/server/routes.ts`) — modify — signed path: one same-id re-ask; an unsigned refusal answers `504 unconfirmed` and keeps the reservation.
- Receiver admission — pass-through — the machine's existing `POST /sessions/spawn` checks decide whether a helper may start.
- `decideAgentSessionPlacement` and `previewPlacement` candidate rules — modify — while the switch is on, a peer must advertise the verb, and the bearer-failure registry is not read for a peer that does.
- `forwardSignedPlacement` outcome reading — add — what counts as started, refused or unconfirmed.

---

## 1. Over-block

**What legitimate inputs does this change reject that it shouldn't?**

- Under signed transport a peer refusal (including capacity) no longer falls back to a local start; the caller gets `409 refused` and must start it again itself. Chosen because the refusal is unsigned (SEC-114, Identity 03:46).
- An unsigned refusal (an older receiver without the signing code, any typed mesh rejection, a signer failure) now holds the helper name: the caller gets `202 unconfirmed` instead of `409 refused`, and that name cannot be placed again until a signed outcome arrives or a person uses a new name. A receiver that never signs keeps names held `unknown` with one attention item each. Chosen because a released name on an unproven refusal is the duplicate-start path (Identity 05:14).
- A receiver with empty origin or weight lists accepts nothing even with receiving on, and does not advertise.
- A ledger restored or synced from another machine blocks receiving until a person moves the file aside (fail closed).
- While sending is on, a peer that has not updated (no advert) gets no placed helpers, though the token hand-off might have worked for a pair of machines that happen to share a token. Chosen on purpose: no fallback to the path that fails and that would give a reason to share tokens. The helper starts locally.
- A capability read that throws counts as not advertised, so a healthy peer with an unreadable heartbeat is skipped until the next beat.
- Six new admissions a minute per origin: a burst of more than six placed helpers from one machine to one receiver inside a minute is refused (`origin-rate-limited`) and starts locally. The spawn route's own limit is ten a minute for all loopback callers together, so the burst would have been refused there anyway, at the cost of the receiver's own spawns.
- A full ledger (500 rows, none droppable) refuses new placements. Reaching it needs 500 requests inside an hour, or 500 unknown outcomes inside a day.
- A command carrying any field outside the accepted set is refused, so a future sender that adds a field is refused by an older receiver until both update. That is the intended reading of "what was signed is what runs".

## 2. Under-block

**What failure modes does this still miss?**

- Mesh answers in general are unsigned (SEC-114); only this verb's terminal answers are signed here. Someone who can forge answers on the path can keep a name held by suppressing the signed answers. A forged refusal no longer frees the name or starts a local copy, and (05:44 correction) a forged start or forged `session-exists` is no longer reported as success or as "session exists".
- Behaviour change while sending is on: a receiver that does not sign (a previous tree, or a signer failure) never gets a start reported as started; its helpers answer 202 / 504 unconfirmed and their names stay held until a person checks.
- A same-id re-ask for a request the receiver never recorded (its first copy was refused before the ledger and the signed answer was lost, or the first copy never arrived and a forged refusal came back) is admitted by that re-ask, inside the ten-minute window. Still at most one helper for the name, under the name the origin is holding for it; after the window nothing re-asks.
- The load reservation is an in-process counter that expires after three minutes regardless; "kept" means not released early, as for a timeout.
- (06:35 correction) An origin crash while the signed send is in flight: the unresolved marker is written in the same durable save as the `pending` entry, before the send, so the name stays held (`pending`, then `unknown`) and no negative or positive list read, window end or 24 h hold frees it. Cost: a crash before the command actually left (nothing reached the receiver) also holds the name until a person checks; that is the safe side of the same ambiguity. The same holds if the send step itself throws after the entry is written: the name stays held `unknown` until a person checks (before, it was freed 24 h after `not-observed`). The heavy-work route keeps no name store; its caller is told 504 "do not retry" as before.
- (07:31 correction, from the red Mini run 734 on 11296dc9) No behavior change. The run's one apparent default-off start was the integration fixture, not the product: both placement tests imported `SHARED_DEFAULTS`, which `src/config/ConfigDefaults.ts` does not export, so they read `undefined` and the receiver fixture fell back to its own enabled config. The tests now read the shipped defaults through `getInitDefaults`/`getMigrationDefaults`, the fixture refuses a named-but-undefined config, and a default-off control and an enabled positive control check both the receiver and the heavy-work route, including which transport was used. The ladder entry's plan was 426 characters against the registry's 400-character limit, which made every registry reader fail; it is shortened and also covers the receive switch. The advert key moves to the end of the advert so an existing source check still finds `ws43JournalLease`. The spec loses an internal marker; the receiver module gets its Rule 3 exemption line.
- The same-id re-ask lives in memory; an origin restart during the window drops it. The durable entry stays held (`pending`, then `unknown` after the window, one attention item) and reconciliation after the restart is read-only, so a helper the receiver did start under that name is never confirmed automatically: a person checks the receiver and starts any rerun under a new name.
- A receipt proves the receiver's key signed it; a receiver machine that is itself taken over can sign anything. That is the same trust the envelope already places in a registered machine.
- The ledger's machine stamp guards against a copied file being honored; it does not stop a person or process on the receiver from editing it.
- Reconciliation ties a session to a request by name and a time window (5 s before the row to 10 minutes after). A different session of the same name started on the receiver inside that window would be reported as the placed helper, marked `reconciled`.
- A receiver that dies mid-admission twice for one request answers `unconfirmed` from then on; a person handles the existing attention item.
- With receiving on, a taken-over machine that the receiver LISTS can start helpers with any prompt within the listed work weights. Unlisted machines cannot. Turning receiving on needs Justin's explicit approval through the Chief (Identity 03:46).
- A very long session list on the receiver makes the sender's signed reconciliation read count as failed.

## 3. Level-of-abstraction fit

**Is this at the right layer?**

Yes. Identity and replay protection stay in the mesh envelope, where every other machine-to-machine command gets them. Whether a helper may start stays in the spawn route, reached over loopback so no second copy of its checks exists. The new module owns only what neither layer has: one request, one outcome. The selectors gain a seam, not a rule about load. A direct call into the session manager was considered and rejected because it would bypass present and future checks on the spawn route.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

**Does this change hold blocking authority with brittle logic?**

No. The capability advert is a signal that selects transport and grants nothing; a forged or stale advert only causes a send that the receiver's envelope checks and admission then judge. The receiver's own refusals are exact comparisons on a closed domain (a hash matches or not, a row exists or not, a counter is under its limit or not), not guesses about meaning. The decision that needs judgment, whether this machine has room, is left whole to the existing admission.

## 4b. Judgment-point check (Judgment Within Floors standard)

**Does this change add a static heuristic at a competing-signals decision point? If yes: why is it not a judgment point within a floor?**

No competing-signals point is added. The spec's decision table classifies each point: the idempotency and crash rules are invariants on irreversible consequences (a second start cannot be undone), the limits are invariants on external constraints (the 30 s request timeout, the shared rate limit, a whole-file rewrite), and the one judgment candidate (may the helper start) is passed to the existing arbiter with "nothing starts" as the floor.

## 5. Interactions

**Does this interact with existing checks, recovery paths, or infrastructure?**

- **The bearer-failure registry (`peerAuthRefusals`)**: unchanged while the switch is off. On, it is not read for a peer that advertises the verb, and a peer that does not advertise is excluded for that reason first. It keeps recording token refusals from other readers.
- **The sender's placement store and reconciliation**: an unconfirmed signed hand-off takes the same path (no local start, name read-only, reconciliation reads, one attention item); the reconciliation read of the peer's session list uses the signed list while the switch is on. New for signed entries: an `awaitingAuthenticatedOutcome` field on the entry (older code ignores it), a same-request-id re-ask from the tick during the window, and the window ending `unknown` for a held entry. The tick re-ask is one mesh call per held name per minute for at most ten minutes.
- **Machine identity registry**: the origin reads `getSigningPublicKeyPem` (the same registry the mesh dispatcher verifies envelopes with). No registry, or no key for the peer, means nothing is authenticated and names stay held.
- **`X-Instar-Placed: 1`**: the loopback admission carries it, so the receiver never places the request again and logs it as `forwarded`. As before, it also skips the receiver's placement name lock and read-only check.
- **The spawn rate limiter and session cap**: apply to the loopback call. The per-origin limit sits in front so one sender cannot use the shared ten a minute.
- **The 30 s request timeout**: the receiver's admission is bounded at 25 s and a 408 is read as unknown; the sender's two tries end at 26 s.
- **The minimum-build fence**: the verb is class `work`, never sent to a below-build machine. A below-build machine can still ask.
- **Open PRs 4125 and 4138 (host-wide spawn cap)** live inside the spawn route, so they apply to a signed placement with no change. **PR 3832** edits the same two files for topic-bound placement; whichever lands second rebases.
- **Local Verify**: untouched.

## 6. External surfaces

**Does this change anything visible outside the immediate code path?**

- Other agents on the same machine: none. The verb is accepted only from registered machines of this agent.
- Install base: new config keys written as `send.enabled: false`, `receive.enabled: false`, `receive.allowedOrigins: []`, `receive.allowedWorkWeights: []`; a new advert flag in the capacity heartbeat; a new awareness entry. Nothing changes in behaviour until an operator sets the switch.
- External systems: none.
- Persistent state: `state/helper-placement-requests.json` on a receiving machine (owner-only, at most 500 rows), created on the first signed placement. `logs/agent-session-placement.jsonl` rows gain `transport`.
- API answers: with the switch on, a placed-helper answer carries `placedVia: "signed"` and `requestId`; the preview shows `no-signed-placement` for a peer without the verb; refusals from the mesh read `mesh:<reason>`. A signed `helper-placement` answer now also carries `receipt` and `receiptSignature` (a peer on the previous tree ignores them). An unsigned refusal reads `202 placementOutcome: "unconfirmed"`, `detail: "refusal-not-authenticated:<code>"` on the spawn route and `504 outcome: "unconfirmed"` on the heavy-work route.
- Timing: the signed send can take up to 26 s before it reports unconfirmed (the token send took up to 15 s). On the automatic path the existing reconciliation reads follow an unconfirmed send, so the route can pass its 30 s request timeout and the caller gets a bare 408; the name is already held read-only in the sender's store, so a retry of that name gets the recorded answer and nothing starts twice. The token path had the same shape (15 s plus the reads). No timeout override is added, so that switch-off behaviour stays as it was.
- Counting: only `POST /sessions/spawn` with `placement: "auto"` writes placement log rows. Signed placements through `POST /pool/heavy-work/spawn` are not in the ladder's count, as its token placements never were.
- Operator surface: none added. The one existing attention item for an unconfirmed hand-off is unchanged.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Not applicable: no dashboard file, approval page or grant form is touched.

## 6c. Delight the user (Delight the User standard)

- Screenshots: no visible change — the change is a machine-to-machine command, config, a state file and API fields; no screen a person sees is touched.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

- **The capability advert: replicated.** It rides the capacity heartbeat every machine already sends and reads (`seamlessnessFlags.signedHelperPlacement`).
- **The receiver's request ledger: machine-local by design.** A row records what this machine's own server process admitted into this machine's own session table; reconciliation reads this machine's own session records. A copy elsewhere could not be acted on and would let a second machine answer "started" for a session it does not run. Spec marker: `machine-local-justification: hardware-bound-resource` (the second-pass reviewer thought `operator-ratified-exception` more exact; noted for the identity reviewer).
- **The sender's placement store: unchanged**, machine-local as shipped.
- Both switches are read per machine and per request; sending and receiving are independent. The receive lists name peers by machine id; a machine that rotates its id must be re-listed.
- Notices: none added; the existing attention item is raised by the sending machine only.
- Durable state on topic transfer: not affected; helpers are topicless.
- URLs: none generated.

**Status surfaces:** no `/status`, `/health`, `/capabilities` or `/channels` answer is added or changed. `GET /pool/placement/preview` (existing, this machine's view of each peer) gains the `no-signed-placement` reason.

---

## 8. Rollback cost

**If this turns out wrong in production, what's the back-out?**

- Set either switch off (or remove it) and restart that machine: both routes and both selectors are what they were, and the receiver refuses the verb. No release needed.
- Hot-fix release: revert the change. The ledger file is inert and can stay; the config key is ignored by older code.
- Data migration: none.
- Agent state repair: none. A helper already started by a signed placement is an ordinary session.
- User visibility: none while off. While on, a rollback mid-hand-off leaves at most an unconfirmed name with its existing attention item.

---

## Conclusion

The baseline tree 08c26465 is fixture-screen-only (Identity 03:56:47). This tree adds the three post-tree corrections Identity named as required for the next reachable implementation: split default-off sending and receiving controls, receiver authorization of the verified origin and placement scope, and same-request-id reconciliation with no local launch on an unsigned refusal, timeout or ambiguous outcome. The existing Mesh signature, recipient, nonce and verb checks are untouched. Nothing has been compiled or run: the Studio runs no tests, so the fixtures go to the Mini screen through Turns. No foundation is split out. Live activation needs Identity's review of fixture results, a Turns-booked isolated Mini placement, and Justin's explicit approval through the Chief.

---

## Second-pass review (if required)

**Reviewer:** pending Identity (echo-identity-and-security-levels)

Round for the 08:43 composition correction: one independent read-only reviewer subagent of the extraction builder (non-author) read the moved factory against v6's server.ts hunk; its findings and answers are in "Round 7" of the convergence report.

Round for the 07:31 correction: one independent read-only reviewer subagent of the builder (non-author) read the delta against 11296dc9; its findings and answers are in "Round 6" of the convergence report.

Round for the 06:35 correction: one independent read-only reviewer subagent of the builder (non-author) read the diff against 859972f2; its findings and answers are in "Round 5" of the convergence report.

Round for the 05:44 correction: one independent read-only reviewer subagent of the builder (non-author) read the diff against 0ee9b28b; its findings and answers are in "Round 4" of the convergence report.

Round for the 05:14 correction: one independent read-only reviewer subagent of the builder (non-author) read the diff against 0325ff52; its findings and answers are in the review-round section of `docs/specs/reports/signed-helper-placement-convergence.md`. That subagent is not the second-pass reviewer; Identity is.
**Independent read of the artifact: pending**

The baseline's earlier second-pass read (an independent reviewer subagent of the first builder) covered the design before these corrections; its record is in the first builder's history and does not cover this tree.

---

## Seen before

Searched: the word placement in pull request titles of every state, origin/main commit subjects from ce8ef4f9 to 6c03b98f, and src/core for answer-signing words (answerSignature, signAnswer, receipt signature, signed answer)
Found: none found landed on main for placement; PR 4579 (merged 2026-12-11) skips a peer refusing this machine's calls on the bearer path; PR 3382/3465 (2026-11-18) built load placement; the purposeBriefCurrent answer signed by the lease holder (PurposeBriefIntake.ts answerBriefCurrent/acceptCurrentAnswer) is the earlier pattern of a signed mesh answer checked against a registered key
Differs: this tree replaces the one-switch fixture baseline 08c26465 with separate send/receive switches, a receiver origin and scope allowlist, a machine-stamped ledger, no local launch on unsigned peer answers, and (05:14 correction) a receiver-signed terminal receipt bound to origin, recipient, request id and payload, with the origin holding the name and reservation until such a receipt arrives; (05:44 correction) an apparent start or session-exists without that receipt is pending on the initial and same-id answers, a session list is never a receipt, and held ownership survives an origin restart read-only; (06:35 correction) the signed unresolved marker is written durably before the command is sent, so an origin crash with the send in flight also leaves the name held through and after the window; (07:31 correction) the default-off and enabled controls read the real shipped defaults instead of an unexported name that read as undefined, and the ladder entry fits the registry's text limit; (08:43 composition) the receiver boot wiring moves out of the startup function into its own module so the car composes under the compiler's limit, with no behavior change

---

## Evidence pointers

- Observed 2026-12-12 02:25 PT: the Studio's signed session-list read of the Mini answered 200 while every placed helper to the Mini was refused on the token.
- Fixtures for the 05:14 correction (not yet run): receipt binding and forgery cases, pre-ledger refusal after an unanswered attempt, unsigned initial refusal held, and the retry fixtures (forged refusal then signed start; unsigned refusal then signed recorded refusal; another request's receipt; no outcome in the window) in `tests/unit/signed-helper-placement.test.ts`; signed and unsigned receipts over the real dispatcher and the heavy-work route (signed refusal 502, unsigned refusal 504 with one same-id re-ask, receipt under an unregistered key) in `tests/integration/signed-helper-placement-mesh.test.ts`; wiring assertions in `tests/e2e/signed-helper-placement-alive.test.ts`.
- Fixtures for the 05:44 correction (not yet run): the final describe "Identity 05:44: an unproven start or session-exists is never terminal..." in `tests/unit/signed-helper-placement.test.ts` (initial and same-id `started` and `session-exists`, each with a wrong and an absent receipt; the valid-receipt control; list-shows-running; restart preservation), the updated cases "UNSIGNED started on the same-id re-ask", "UNSIGNED start from the tick re-ask keeps the entry pending" and the signed end-to-end; and in `tests/integration/signed-helper-placement-mesh.test.ts` the heavy-route cases "UNSIGNED start over the route" and "start whose receipt is signed by a key that is not the receiver's registered key".
- Fixtures (not yet run; Mini screen through Turns): `tests/unit/signed-helper-placement.test.ts`, `tests/integration/signed-helper-placement-mesh.test.ts`, `tests/e2e/signed-helper-placement-alive.test.ts`, `tests/unit/lint-dev-agent-dark-gate.test.ts` (golden line map), `tests/unit/identity-piece2d-fence-lease-routing.test.ts` (baseline change kept), `tests/unit/agent-session-placement.test.ts` (bearer path unchanged, screened for regression).
- Fixtures for the 07:31 correction (not yet run): in `tests/integration/signed-helper-placement-mesh.test.ts`, "both controls off by default" (real shipped defaults; the command travels signed and is refused `signed-placement-off`, nothing admitted, no ledger row), "positive control: the same shipped defaults with only receiving switched on", "default-off control over the route" (no signed call, the legacy token hop only) and "positive control over the route" (one signed call, one helper); in `tests/unit/signed-helper-placement.test.ts` the defaults case now reads all four shipped default sets. Red-run evidence: Mini receipts for run 734 (spl5).
- Fixtures for the 06:35 correction (not yet run): in the final describe of `tests/unit/signed-helper-placement.test.ts`, "restart with the send still in flight" (the on-disk entry carries the marker at the moment of the crash; list reads and a new request never release or restart the name), "post-window negative list after an in-flight restart" (window ends `unknown`, not `not-observed`; not-running reads days later never free it), and the control "the bearer path writes no marker ... a signed start with its valid receipt clears the marker".
- Spec and report: `docs/specs/signed-helper-placement.md`, `docs/specs/reports/signed-helper-placement-convergence.md`.
- Composition correction (not yet compiled; booked narrow tsc through Turns): `tests/e2e/signed-helper-placement-alive.test.ts` "production wiring" now checks server.ts's one call and reads the factory text from `src/commands/signedPlacementBootWiring.ts`. `tests/unit/signed-placement-boot-wiring.test.ts` runs the real getter (built on first use, reused, refuses while receiving is off).
- No production spawn was attempted.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This is a new capability, not a fix to a prompt, hook, config, skill or standards text.

Self-triggered controller check: the sender's retry and the receiver's one re-admission are not self-triggered controllers. Each runs only inside one caller's request, never on a timer or a monitor. The 05:14 correction adds one timer-driven action: the existing pool tick re-asks the same request id for a held signed entry. Bound: one mesh call per held name per minute (PENDING_RECHECK_MS), only while the entry is `pending`, at most ten minutes (RECONCILE_WINDOW_MS), only in memory, and the receiver answers a recorded outcome without a second admission for any request it has a row for. Bounds: two sends per request (26 s), one re-admission per row for its lifetime, six new admissions a minute per origin. The verb pattern of `scripts/lib/self-action-detect.mjs`, applied by grep to the added lines (the script itself was not run), matched none.
