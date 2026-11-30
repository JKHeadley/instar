# Side-Effects Review — Test-machine version self-heal, PR 1 (lead side)

**Version / slug:** `test-machine-version-self-heal-lead`
**Date:** `2026-11-28`
**Author:** `echo (Scaling the Test Line, topic 145097; CMT-2069)`
**Second-pass reviewer:** `independent reviewer subagent (response appended)`

## Summary of the change

Tier 2 (converged 6 rounds, approved; see `docs/specs/test-machine-version-self-heal.md` and its report). About 25 files; new module directory `src/localVerify/lineSteward/` (8 files) plus small edits to the advert, the updater, the routes, the server wiring, config migration, backup lists, the state registry, one awareness entry and one Registry First row; 3 test tiers (51 unit, 17 integration, 3 E2E over real HTTP). 1 commit attempt expected.

Why: on 2026-11-28 the M5 sat out of the verify line for a day behind an undeclared maintenance fence plus a version skew nobody could name (identical files under a different Node), and Justin called it "an unacceptable failure". PR 1 is the LEAD half of the Line Steward:

- **Shared surface.** The block's pure shape (field list, alphabets, byte cap, canonical payload, receive clamp, component parser) lives in `src/core/verifierAdvertShape.ts` with no Local Verify imports, so the advert clamp in core does not pull the verifier policy tree into the Stage-B certified closure (the file is excluded from the certified set with its reason); signing and verification stay in `lineSteward/verifierAdvert.ts`. Six fingerprint components computed once at boot in one pass (byte-identical `verifierVersion` to the admission hash, tested) and served in peer-status; the lead's heartbeat carries a signed `verifier` block (Ed25519 machine key, domain `instar-lv-verifier-advert-v1`, own 1.5 KiB cap; `MC_BLOCK_BYTES_MAX` raised by that amount); `clampCoherenceAdvert` shape-clamps it and drops a bad block, never the advert.
- **A2 fences.** `state/local-verify/peer-fences.json` records, two-phase create/lift bound to `monitoring.localVerify.peer.fenceSetHash` in ONE config write (the whole `peer` object through LiveConfig), boot recovery of a half-written step, `unknown` when the config bit has no matching set (alarm-only), cap 16, the lift authorization matrix (`clearsWhen` is the authority, not `by`), `PATCH /config` interplay (a direct `peer.enabled=false` mints a `manual` record; `true` from a plain bearer is refused while records are active).
- **A1/A3 lead state.** `skew.json` (open row per peer + closed ring) and `line-episodes.json` (open episode + ring) written only by the lease holder, bounded (attempts 20 with `droppedCount`; rings 50 / never younger than the flapping window / ceiling 300), adopted on takeover through the new signed pool read `line-episodes-pull` (no bearer fallback; unreadable ⇒ `historyNotRecovered`, budget one).
- **A3 monitor + A4 alarms.** 60 s tick on the lead only; reason codes `skew:<causes>`, `peer-disabled` (labels quoted beside the code), `memory:<level>` ("out for memory"), `unreachable`, `restart-pending`, `service-not-built`, `verifier-hold`, `qualification-withdrawn`, `unknown`; one alarm per episode after 30 min to `selfHeal.alarmSession` (default the Local Verify operator session; Echo sets `echo-chief-of-staff`), reminders 2 h / 6 h / daily x3, re-armed once by a new reason, back-in-line note for alarmed episodes; attention item when the notifier does not deliver; two-failure alarm, flapping and lead-unstable breakers, permanent-failure record.
- **A5 routes.** Extended `GET /local-verify/peer-status` (answers with `serviceBuilt:false` on a machine whose service was not built; falls through when the steward is off), `POST /local-verify/peer/fence` (+`lift`), `POST /local-verify/peer/probe`, `GET /local-verify/skew|out-of-line[?scope=pool]`, `POST /local-verify/skew/:machineId/attempt` (peer-signed, replay-protected, 8 KiB), `POST /local-verify/out-of-line/:machineId/ack`, `POST /updates/apply-exact` (loopback only; `AutoUpdater.applyExactVersion` → `UpdateChecker.installExactVersion`, fence/validate/rollback kept; on a peer the target must equal the lead's advertised running version or the installed one).
- **Plumbing.** `monitoring.localVerify.selfHeal` knobs with ranged floors (`resolveSelfHealConfig`), `migrateConfigLineStewardDefaults` (no `enabled`), deep merge of the `monitoring.localVerify` subtree in `PATCH /config`, route-timeout row, backup include/exclude, two registry entries with retention, awareness entry `line-steward.md`, one Registry First row.

Not in this PR <!-- tracked: CMT-2069 --> (PR 2, Sunday evening, same spec): the peer half (idle-point quiesce, `notePause` admission close, the install-lift-restart-recheck sequence, the steward restart flag on `RestartDeferralState`, the self-action controller registration with its oscillating-lead fixture, attempt reservations). The lead half ships complete: every lead-side route, store, alarm and the pool read are live and tested; a peer without PR 2 shows its fences and components and is alarmed, it just does not heal itself yet.

Carrier for the PR 2 items named above:

> **CMT-2069** — "Scaling (topic 145097) owns it. Design: .instar/state/handoffs/test-machine-version-self-heal-design-145097.md. Live verification tracked as CMT-2404 (failure-callout investigator)."

## Decision-point inventory

- Out-of-line classification (`classifyMachine`) — **add** — enumerable inputs (fetched status fields, breaker, memory level, component equality) to an enumerable reason set. Signal: it decides what the alarm says, never whether a verify runs.
- Alarm timing (30 min, reminder ladder, flapping/permanent breakers) — **add** — notifications only; the operator's rule for the 30 min and the two failures (spec Frontloaded Decisions).
- Fence lift authorization (`mayLiftFence`) — **add** — a static matrix over three principal classes and the `clearsWhen` predicate; it gates a config write on the machine's own verifier role. Invariant per spec: a `manual` fence is a decision whose end condition nobody declared.
- `PATCH /config` `peer.enabled` — **modify** — a disable mints a record; an enable while records are active needs a person. Same matrix.
- `POST /updates/apply-exact` target rule — **add** — on a peer only the lead's advertised version (verified signature) or the installed one; the identity build fence stays in `applySelectedUpdate`. Deterministic guard on an irreversible action.
- Peer admission (`LocalVerifyService` equality on `verifierVersion`/`policyHash`) — **pass-through, untouched** — nothing here admits or refuses a verify.
- Advert receive clamp — **modify** — a bad `verifier` block drops the block, never the advert (symmetric with the alarm marker).

---

## 1. Over-block

- A legitimate `until:` further than 30 days ahead is refused (`until-beyond-30-days`); a longer hold uses `manual`. Range 1–90 days by config. Deliberate (spec: a date further out is more likely a typo).
- A plain bearer caller cannot lift a `manual` fence or re-enable a fenced peer through `PATCH /config`; a person (dashboard PIN session or paired app) or a machine-signed alarm-session call can. Scripts that used to flip `peer.enabled=true` must now lift the record or carry a person's session. This is the point of A2.
- A checkable fence whose predicate cannot be evaluated (no verified lead advert on a peer yet) reads as not met, so a bearer lift gets 403 until the lead's block arrives; a person can still lift it.
- `apply-exact` on a peer refuses any version but the lead's advertised one or the installed one, even when the operator means it; the operator uses the lead or the ordinary `/updates/apply`.
- `fenceSetHash` is never patchable; a tool that copied a whole config block back would be refused with a pointer to the fence route.
- `peer-status` from a machine whose steward is on but whose service is off reports `enabled` from the config bit and `serviceBuilt:false`; the lead classifies `service-not-built`, not `peer-disabled`, when the bit is true.

## 2. Under-block

- Classification reads self-reported peer status over the bearer channel (not signed): a peer can misreport `serviceBuilt` or its components. Components are advisory (they pick the repair and the words); admission stays with the lead's equality test on the same self-reported hashes it already trusted. The probe (signed nonce) only proves liveness and key, not honesty.
- The alarm-session machine-signed principal accepts any REGISTERED pool machine's signature naming the configured session; it cannot verify which machine actually serves that session. Recorded as `machine:<id>`, never a person. Named limit.
- `memoryReason` comes from the pool registry's capacity report; a stale report classifies a recovered machine as `memory:` for one registry refresh.
- A fence created by `mintForDirectDisable` carries `by: config-patch`: it says a config write happened, not who did it; the audit row carries the principal class.
- `unknown` is detected from the config/hash mismatch; an attacker with write access to both the file and the config can forge a consistent pair, but that is full local access already.
- The lead's `verifierHold` reason is read from `snapshot().verifierHold`; while the lead holds the verifier every peer shows the code, which is the truth (no work goes out) but reads as if each machine were at fault; the rendering says "the lead holds the verifier".

## 3. Level-of-abstraction fit

The steward is deliberately OUTSIDE `LocalVerifyService` (spec): the M5 had no service built and so had nothing to serve its fences. Classification and alarms are a new detector layer that reads what already exists (peer status, breaker, pool registry, lease). Fence records own the one config bit that used to be written raw. The updater gains one exact-install path that re-uses every existing step. The pool read re-uses the signed-read machinery with its own kind and no bearer fallback. No smarter gate exists for "is a test machine out and why"; the attention surface and the agent-message sender are the existing consumers.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate (alarms to the operator's session; attention items; the steward's state read by the peer half in PR 2).
- [ ] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context.
- [ ] ⚠️ Yes, with brittle logic — STOP.

The two places with authority are enumerable invariants the spec classified as such: who may lift a `manual` fence (a declared end condition exists or a person decides), and which version a peer may install (the lead's signed advert or the fence). Neither reads user text; neither blocks a verify; both are deterministic over a closed domain. Everything else is a signal: nothing here changes which peer is admitted (the equality test is untouched, tested) or holds a message.

## 4b. Judgment-point check (Judgment Within Floors standard)

Every timing and history knob is a judgment-candidate with a deterministic floor in config (`resolveSelfHealConfig`: out-of-range falls back to the default with a logged warning, never silently), arbiter the alarm recipient. The two static rules (`mayLiftFence`, apply-exact target) are invariants with `basis: external-constraint` (the Chief of Staff's ruling 1b76fdb5) and `basis: irreversible-consequence` (an arbitrary older install). The spec's `## Decision points touched` carries each row.

---

## 5. Interactions

- **Shadowing:** the extended `GET /local-verify/peer-status` is registered before the Local Verify route and calls `next()` when the steward is off, so the old answer stands exactly when nothing is wired. When on, it answers `{...service.peerStatus(), ...extension}` with `enabled` from the service (which reads the same live config bit) and `serviceBuilt` from presence. `makePeerClient.status()` in the existing dispatch path still returns null for `enabled:false` (so a disabled peer gets no work), unchanged.
- **Double-fire:** the existing `notePeerSkew` audit rows and the steward's skew rows both describe a skew; the former is audit-only and stays. Two alarm paths (the memory attention item from machine care; the steward's `memory:` reason) can both speak about memory: the steward's is one line inside the 30-minute message, the item is machine care's own. Named, not removed.
- **Races:** fence create/lift are two-phase with CAS on `(peer.enabled, fenceSetHash)` read before and after the record write; a concurrent config change fails the CAS and the record is rolled back (tested). Boot recovery completes or rolls back `pending`/`lifting` against the config it finds (tested). The lead's state files are written by one process (the lease holder), atomically, 0600. `PATCH /config` and the fence route both write `peer` through LiveConfig's single-key atomic write.
- **Feedback loops:** the steward reads peer-status every tick and alarms; alarms go to a session, never back into config. A superseded skew (lead version change) opens a new episode; more than 3 in the window stops repairs for that machine (`lead-unstable`) rather than chasing the lead.
- **Heartbeat:** the advert gains an optional block; `_coherenceBeatSeq` now increments in a `finally` so a builder fault still advances it (before, a thrown builder skipped the increment too).

## 6. External surfaces

- Other agents on the machine: none (per-agent state dir and routes).
- Install base: dark on the fleet (`selfHeal.enabled` omitted ⇒ `resolveDevAgentGate`); `migrateConfigLineStewardDefaults` writes the knobs only where a `monitoring.localVerify` block exists; the extra peer-status fields and the advert block are harmless to older readers (clamp drops an unknown block shape; older `clampCoherenceAdvert` ignores unknown keys by rebuilding).
- Other machines: a lead on this PR reads peers on older code as `components-unavailable`/`skew:components-unavailable` when hashes differ and in line when they agree; a peer on older code gets a `verifier` block it ignores. `line-episodes-pull` on an older machine answers `no-handler`; with no bearer fallback the new lead starts with `historyNotRecovered`.
- External systems: none (no GitHub, no Telegram directly; the agent-message sender decides delivery).
- Persistent state: three new files under `state/local-verify/` (registry entries with retention; backup include for the lead files, exclude for fences), one new config subtree, one new config key under `peer`.
- Timing: ticks every 60 s, one HTTP GET per registered peer (4 today), under the existing 10 s client timeout; a probe POST only when a skew closes.
- **Operator surface (Mobile-Complete):** the operator's actions are ack and manual lift; both accept the dashboard PIN session and the paired app's device principal. No new dashboard page in this PR: the alarm message carries the route and the dashboard's existing config/PIN flow authenticates; the awareness entry tells the agent to do it for the operator. The Needs-you list integration is not added here; it lands with PR 2's live proof. <!-- tracked: CMT-2069 -->

## 6b. Operator-surface quality

No operator surface file (dashboard markup, approval page, grant form) is touched — not applicable.

## 6c. Delight the user

No screen a person sees is touched — not applicable.

## 7. Multi-machine posture (Cross-Machine Coherence)

- Skew rows and line episodes: **unified**. Written only by the lease holder, served pool-wide via `?scope=pool` (signed `line-episodes-pull`), adopted by the next lead on takeover (tested: adoption and the unrecovered fallback). Registry scope `must-be-coherent`, transport `signed-pool-read`.
- Fence records: **machine-local, proxied-on-read**; `machine-local-justification: physical-credential-locality` (the record binds to this machine's own verifier-role config bit). Served in peer-status, read by the lead; excluded from backup and git sync so a copied record never becomes a fence.
- Alarms: one voice, the lease holder only (a standby's tick returns `standby`, tested).
- Advert block: emitted only by the lease holder (`advertBlock` returns null otherwise, tested).
- Generated URLs: none. User-facing notices: the alarm session only, through the agent-message sender's own gating.

## 8. Rollback cost

Set `monitoring.localVerify.selfHeal.enabled=false` (or revert the PR): the steward, its routes and the advert block stop; the peer-status falls through to the service's own; `PATCH /config` returns to the one-level merge for `localVerify` (the deep merge lives in the route and is gated by `ctx.lineSteward`; with the steward off, the fence interplay is skipped and the merge stays deep, which is strictly safer). State files stay inert. `peer.fenceSetHash` left in a config is ignored by older code. No data migration to undo; `applyExactVersion` is reachable only through its route.

## Tests

- Unit (51): components in one pass equal the admission hash, cause set, advert build/verify/tamper/clamp/drop, byte caps, config floors; fence create/lift matrix, CAS, write failure rollback, boot recovery three ways, unknown posture, cap, notes; classification for every reason code, alarm rendering, rings, standby, 30-minute alarm once, reminder ladder with daily cap and re-arm, back-in-line, undelivered alarm → attention, ack, skew open/close/probe, superseded + lead-unstable, signed attempts with replay/stale/oversize/forged, extended self status, probe answer, takeover adoption and unrecovered fallback.
- Integration (17): the real routes pipeline over a real config.json + LiveConfig built by `buildLineSteward`: extended peer-status, 401/503/404 paths, fence create writes the config bit and hash in one write, lift matrix (bearer 403 on manual, PIN 200, checkable lifts when it holds), `PATCH /config` deep merge keeps `peer` under a `laneShards` patch, disable mints a record, enable refused for bearer / archived by PIN, `fenceSetHash` not patchable, unknown posture, views, ack authorization, apply-exact lead/peer/503/forwarded rules.
- E2E (3): two instances built by the production wiring over real HTTP with real machine identities: in line → fenced (label quoted) → one alarm after 30 min to the configured session → checkable lift through the lead's signed advert read from the registry → back in line after the hysteresis with one note → `unknown` behind a bare config bit → the pool read serves the lead's files; memory wording and standby no-op; the signed advert block clamps clean and verifies against the lead's registered key, components-unavailable for a block-less peer.
- Adjacent suites green on the branch: machine-coherence advert/manifest, peer-presence-puller, MeshRpc, sec114 signed reads, signedPoolReads awareness (one expectation extended for the new kind), claude-md core headroom, awareness registry, enableAction validity, self-action convergence, AutoUpdater (4 files), UpdateChecker, BackupManager never-backup, backup-manager, lint-state-registry, request-timeout.

---

## Second-pass review

Reviewer (independent subagent, no author context, 2026-11-28 20:54 PST): **Concern raised** on eight points. Verdicts it confirmed: the admission equality test is untouched and no steward output feeds it; the fence CAS is real and every crash ordering recovers at boot; a bearer cannot lift `manual` by either route; the advert payload is canonical over every field but `sig` and a bad block drops only the block; the gate condition, the beat counter and the audit annotation are correct. Folds before commit:

1. A fenced peer tripped the Local Verify breaker (its client returned null on `enabled:false`) and the steward then read it as `unreachable`. Folded: `makePeerClient.status()` returns a disabled status (also for `serviceBuilt:false`), `LocalVerifyService` skips it without a failure and without a skew row, `classifyMachine` treats a fresh 200 on its content and the breaker only with a cached non-answer (`fresh:false`). Tests: `borrowedWiring` (client), `peerVerifier` (no breaker, no skew row across the breaker threshold), `line-steward-lead` (fresh vs cached).
2. A skew row closed `cleared-externally` on an unreachable tick or before the lead's components existed, resetting failures and feeding the flapping count with the repair's own restart. Folded: rows change only on a live observation (200 + lead components); unreachable and lead-null leave the row as it is. Test: `a skew row survives the peer being unreachable…`.
3. `first-lane-after-repair` unwired. Folded: `lvHooks.onRecord` calls `steward.noteLaneResult(record.machineId)` for a peer's record.
4. The lead block was consumed with only signature + holder checked. Folded: `wiring.leadBlock()` requires `leaseEpoch` = the current epoch, receipt and `issuedAt` within `advertFreshnessBeats` full beats (one minute each), `issuedAt` not older than the last accepted block from that holder, then the signature. Named in Under-block: a stale registry entry can no longer satisfy a lift or an apply-exact target.
5. `seenAttempts` unbounded across episodes; dead field. Folded: pruned when a row closes, bounded to 64 episodes; dead field removed.
6. Byte-cap invariant unasserted. Folded: `MC_FLAGS_BYTES_MAX + MC_MARKER_BYTES_MAX + MC_VERIFIER_BYTES_MAX ≤ MC_BLOCK_BYTES_MAX` asserted, plus a worst-case advert through the clamp.
7. A bearer could fence over an `unknown` disable and so make it "known", then lift it; a bearer could re-enable an unknown bit through `PATCH /config`. Folded: `FenceStore.create` refuses `unknown-posture` unless the principal is a person; the PATCH enable path refuses an unknown bit from a plain bearer. Tests in both tiers.
8. `restartRequested` could read true when the same-version cooldown declined the restart; the alarm subject hardcoded 30 minutes; the ack kept no session claim. Folded: `restartRequested` is true only when this call moved `lastRestartRequestedAt`; the subject renders `outOfLineAlarmMs`; the ack stores an optional quoted `claim` (≤ 64 chars, control characters stripped) beside `ackedBy`. The state-dir `.gitignore` already ignores `state/` wholesale (GitStateManager), so no entry is added.

After the folds: unit 55 (advert 16, fence 16, lead 23) + the two Local Verify suites extended; integration 17; E2E 3; `tsc` clean.

---

## Class-Closure Declaration

- **defectClass:** `unbounded-self-action`
- **closure:** `gap`
- **gapItem:** `ACT-1322` (register the Line Steward in `SELF_ACTION_CONTROLLERS` with the lead-flips-every-tick fixture; due with PR 2, Sunday evening)
- **component:** `LineSteward`
- **why a gap, not a guard, in PR 1:** the self-triggered CONTROLLER of this spec (the peer half that installs and restarts at an idle point, B2) is PR 2's; what PR 1 adds are the lead's alarms and a liveness probe, each bounded by construction (one alarm per episode; reminders at 2 h, 6 h, then daily at most three times; one re-arm per new reason; one probe per skew closure; the two-failure, flapping and lead-unstable alarms once each). The convergence ratchet entry lands with the controller so a single registry row covers the whole loop (notify + restart) instead of two half-entries.
