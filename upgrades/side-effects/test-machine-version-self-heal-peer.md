# Side-Effects Review — Test-machine version self-heal, PR 2 (peer side)

**Version / slug:** `test-machine-version-self-heal-peer`
**Date:** `2026-11-28`
**Author:** `echo (Scaling the Test Line, topic 145097; CMT-2069)`
**Second-pass reviewer:** `independent reviewer subagent (response appended)`

## Summary of the change

Tier 2, the second half of the converged and approved spec `docs/specs/test-machine-version-self-heal.md` (Part B; PR 1 #4098 shipped Part A, the lead half). Stacked on PR 1's head. One new module `src/localVerify/lineSteward/PeerSteward.ts`, the updater's restart seams, two seams in the Local Verify service (steward pause, drain), the wiring and the server composition, one self-action registry entry, two registry/backup rows, three test tiers (24 + 5 + 1 new unit tests, 2 integration, 1 two-machine E2E).

Why: a test machine that falls out of the verify line (the M5 incident, 2026-11-28) must put itself back without a person. PR 1 made the lead NAME the cause and alarm after 30 minutes. PR 2 makes each peer REPAIR the one cause it can (its instar version) and lift its own clearable fences, at its idle point, with every attempt reserved on the lead first.

- **Trigger table (Part B head).** On a configured test machine that is not the lease holder, a 60 s tick acts when (a) its live components differ from the lead's accepted block and the only cause is the instar version (the verifier files follow it); (b) an active fence record has a checkable `clearsWhen` that holds now; (c) a lift happened but no restart followed within the attempt spacing. The lead's block must be accepted by the PR 1 wiring (signature, holder, epoch, freshness, monotonic `issuedAt`) and seen three agreeing beats in one (holder, epoch, bootId) run (a window that scales with the configured tick) before anything moves; a lead whose version flips never drives an install (`lead-unstable-block`). On the lease holder the peer half is a no-op (`standby`).
- **B1 fences first.** `manual` or `unknown` records, a qualification fence, a memory fence or this machine's own memory pressure stop everything (`waiting:<code>` recorded once per change, never per tick). A lead whose block shows `installedVersion ≠ instarVersion` is waited for up to `restartHoldMaxMs`, then the peer heals to the lead's RUNNING version.
- **B2 idle point.** Admission is closed first through `LocalVerifyService.setStewardPause` (composed into the same pause decision the updater's pending-update uses, so no new verify starts) and the lead-side status reports `quiesced: true`; only then is the drain read through the new `LocalVerifyService.drained()` (no run in flight or starting, no peer run, no foreign suite holder; the steward's own pause is deliberately not folded in). A drain that never comes releases the pause after `restartHoldMaxMs` and the whole sequence starts over. The pause is held ONLY while the repair is in progress (`draining`, `applier-busy`, `restart-held` within the bound, `restart-pending`); every other wait, `standby` after a lease takeover and a disabled steward give the line back at once.
- **B3 repair by cause.** `instar-version` → `AutoUpdater.applyExactVersion(leadVersion, { reason: 'line-steward', episodeId, stewardRestart: true })`; `applier-busy` retries on the SAME reservation with 1 / 2 / 4 min backoff, bounded by `restartHoldMaxMs`, then one failure is charged; install failure reports `failed` and releases the pause. Node, policy, protected-path and components-unavailable differences are alarm-only (the lead names them).
- **B4 lift inside the committed restart.** `AutoUpdater` gains a `stewardRestart` flag on `gatedRestart` and `RestartDeferralState` (holds and the cascade dampener kept; the restart window and the same-version cooldown bypassed; the flag survives a durable deferral and its retry), `requestStewardRestart` (planned server-only restart with no install, for the fence-only case), and a `restart-committed` listener run after every hold has passed and immediately before the restart request is written. The peer's listener lifts exactly the records whose own predicate holds at that moment (`fingerprint-equals-lead` requires Node, policy and protected list to already match; the target replaces the version and the verifier files) and marks the pending repair `committed`. After boot (a different process boot id than the one that committed; the process that committed never re-checks itself) the steward re-checks the live components against the lead's block on EVERY tick until it resolves, so a lead block that arrives a few beats after boot still completes the repair: match → `outcome: ok, repaired-match`; lead moved on → rollback + `superseded`; uncommitted restart (crash, or another restart) → rollback + `failed: restart-not-committed`; lifted but unequal → re-fence `by: line-steward` with the original condition + `failed: post-boot-mismatch-<causes>`.
- **B5 bound and alarm.** The episode id is the lead's (its open skew row names it; the lead refuses any other id), read from `GET /local-verify/skew` on the lead before each attempt; a reservation is POSTed, signed (`instar-lv-skew-attempt-v1`), BEFORE any side effect, and the outcome after. Sequence numbers continue from the local log per episode, so a restart between attempts never replays a (kind, seq). Budget 2 (1 when the lead's history was not recovered or the lead's row is unreadable: local log fallback), spacing `attemptSpacingMs`, then the 60 min / 4 h / 24 h rungs (a failed outcome past the budget carries its `rung`, `daily` at the third, which is what trips the lead's permanent-failure breaker), or at once when the lead's version moved since the last failure; a `flapping` / `permanent-failure` / `lead-unstable` breaker on the row stops repairs until acked. A lead that answers but has no row yet is waited for one spacing (its probe runs on its own tick), then the local log applies. A fence-only repair (equal versions) has no skew row: its records stay in the local log.
- **Self-action controller.** `/* @self-action-controller: line-steward-repair */` registered in `SELF_ACTION_CONTROLLERS` with a lead-flips-every-tick fixture whose restart posture is `pressureSurvives: true` (the budget and the last attempt time live in the lead's row and the local log, read back after boot).
- **Plumbing.** `state/local-verify/steward-pending.json` (one staged repair) and `steward-attempts.json` (newest 50) under a new registry category `local-verify-steward-peer` (machine-local, `physical-credential-locality`: the record describes this machine's own shadow install), both excluded from backup; `GET /local-verify/peer-status` gains `steward` (pending repair, last wait, local attempts, pause state); server composition passes the updater seams, the machine's own memory pressure and the pool's peer addresses.

The spec's Part B is implemented in full in this PR; the live proof on the Laptop is CMT-2404 (Throughput), the 06:40 job edit is Throughput's (THROUGHPUT-0640-JOB in the spec).

## Decision-point inventory

- Trigger table + `repairable` (`PeerSteward.tick`) — **add** — enumerable inputs (component causes, fence predicates, status timestamps) to one of: act, wait with a code, nothing. Signal: it decides whether THIS machine installs the lead's version; it never admits or refuses a verify.
- Fences first (B1) — **add** — a static matrix: any `manual`/`unknown`/qualification/memory record stops the steward. Invariant per spec (a decision whose end condition nobody declared).
- Fence lift inside the committed restart — **modify (consumer)** — calls PR 1's `FenceStore.lift` with principal `steward` and the predicate; the store's CAS and `mayLiftFence` are the authority, untouched.
- Steward restart bypasses (`gatedRestart` flag) — **modify** — the same-version cooldown and the restart window do not apply to a steward restart; holds, the dampener and the session gate still do. Deterministic, scoped to the flag.
- Repair budget / rungs / breakers (B5) — **add** — thresholds from config floors (`resolveSelfHealConfig`), state from the lead's row; the operator's rule (two failures) sets when the alarm fires, the rungs set when retries stop waiting.
- Peer admission (`LocalVerifyService` equality) — **pass-through, untouched** — the steward pause closes NEW starts the same way a pending update does; nothing new admits or refuses a run.
- Attempt record acceptance on the lead — **pass-through, untouched** (PR 1) — the peer now sends the lead's own episode id; the lead's checks (signature, replay, episode match) stand.

---

## 1. Over-block

- A version-only difference whose verifier still ADMITS the peer (same files, same policy, different `instarVersion`) is not repaired: the admission test is the spec's definition of skew, and the line is fine. The lead's skew row for it stays open until the next ordinary update closes it. Named, accepted.
- Any difference beyond the instar version (Node, policy, protected list) is alarm-only; the steward waits and reports `nothing-to-do` with the causes. Deliberate (spec B3: no Node installer).
- A lead that answers but has not opened a skew row for this machine costs one attempt spacing (10 min) before the peer proceeds on its local log with budget one. Deliberate: the reservation must name the lead's episode.
- Three agreeing beats (3 min at the default cadence) before any action, and again after every jump in the clock: a repair never starts on a single block.
- While the lead itself has an update pending, the peer waits up to `restartHoldMaxMs` (2 h) before healing to the lead's running version.
- A fence-only repair still costs one planned restart (the service is built at boot), even when nothing else changed. Spec B4: one restart covers install and re-enable.
- Admission closes for the whole drain wait (bounded by `restartHoldMaxMs`); on a busy machine a repair can keep new verify starts off for up to that bound before giving the line back.

## 2. Under-block

- `drained()` reads the service's in-flight run, a starting run, a peer run and the foreign suite holders (the wrapper's holders file). A wrapped push outside those four is not seen by the service either; named limit, same as the updater's own holds.
- The steward trusts the lead's row for budget and breakers over bearer HTTP (the lead's own server, same trust as every pool read with a bearer); a forged row could grant an extra attempt, bounded by the local log's own count (max of both).
- `onRestartCommitted` lifts records with the components as they are BEFORE the new process runs; a `fingerprint-equals-lead` lift therefore assumes the install brought the lead's files. The post-boot re-check catches a wrong assumption and re-fences, at the cost of one restart.
- A steward restart bypasses the restart window: a repair can restart the server during working hours. The spec frontloads this (no time-window rule for repair); holds and the dampener still apply, and admission is closed first.
- `memoryHold` reads `MachineLoadSampler.memoryPressure()`; while the sampler has no reading the steward proceeds (pressure unknown reads as no hold). The lead's own `memory:` classification covers the alarm side.
- The applier-busy wait charges one failure only after the hold bound; a permanently busy updater therefore costs the episode's budget one failure per bound, which is the spec's intent (it is a real failure to repair). Its retries reuse one reservation, so the lead's row keeps one record per attempt.

## 3. Level-of-abstraction fit

The peer half lives beside the lead half in `lineSteward/` and reaches the updater, the service and the fence store through named seams, never by reimplementing them: the install is the existing exact-install path, the restart is the existing gated restart with one flag, the pause is the existing pending-update pause with one more source, the lift is the existing CAS lift. The one genuinely new mechanism, "do the lift inside the committed restart", is a listener on the restart request because that is the only point where every hold has already passed. The alternative (lift first, then restart) is exactly the half-state the M5 incident sat in.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate (attempt records on the lead's row; the lead's alarms to the operator session; `steward` in peer-status).
- [ ] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context.
- [ ] ⚠️ Yes, with brittle logic — STOP.

The steward decides one thing with authority: whether this machine installs the lead's exact version and restarts. That decision is deterministic over a closed domain (the lead's signed block, the fence records, the budget), reads no user text, and is bounded by the lead's breakers and the operator's ack. Nothing here admits or refuses a verify; the steward pause only closes NEW starts while the repair is in progress, the same way a pending update does.

## 4b. Judgment-point check (Judgment Within Floors standard)

Every timing knob (tick, attempt spacing, rungs, restart hold bound, advert freshness beats) is a judgment-candidate with a deterministic floor in config (`resolveSelfHealConfig`), arbiter the alarm recipient. The static rules (fences first; install only the lead's advertised version; the lift matrix) are invariants with the bases the spec's `## Decision points touched` records.

---

## 5. Interactions

- **Shadowing:** the steward pause is OR-ed into the same `paused` decision as the pending-update pause and the planned-restart pause; none shadows another, and a throwing steward pause reads as no pause (tested).
- **Double-fire:** the updater's own `applyPendingUpdate` and the steward both call `gatedRestart`; `isApplying` serialises installs (`applier-busy`), and a steward apply for the same target cancels a deferral for a different one exactly as a manual apply does. The `stewardRestart` flag is recorded at all three deferral sites (holds, restart window, active sessions) so a retry from any of them re-enters with it. The restart-committed listener fires for EVERY restart request (ordinary updates too); the peer's listener does nothing without a pending repair, and refuses a version that differs from its staged target.
- **Races:** a reservation is written before the install; the pending file is written before `applyExact`; the committed flag is written inside the listener before the restart file; a crash between any two steps is reconciled at boot (rollback + `restart-not-committed`). The lead's row is read once per tick and reused for the budget (one read, no torn view). The pause is set before the drain read, so a run admitted between them cannot exist (tested in the service suite: paused ⇒ no spawn).
- **Feedback loops:** the lead flipping versions is the loop this controller models; three agreeing beats + the episode budget + the lead's `lead-unstable` breaker bound it (fixture in `SELF_ACTION_CONTROLLERS`). The peer's re-fence after a mismatch opens a new `fingerprint-equals-lead` record, which the same steward may lift again only after the next install, charged to the same budget.
- **Heartbeat / advert:** unchanged (PR 1); the peer only READS the block.

## 6. External surfaces

- Other agents on the machine: none.
- Install base: dark on the fleet (the peer half builds only when the steward applies, which is the PR 1 development-agent gate, AND the updater seams exist); a fleet agent sees the new `steward: null` field in peer-status only when the steward is on.
- Other machines: a peer on this PR against a lead on PR 1 code works (the lead's routes are PR 1's); a peer on PR 1 code against this lead does not heal (alarm-only, as before). The attempt records sent are the PR 1 shape with the lead's own episode id.
- External systems: the npm registry through the existing exact-install path (PR 1).
- Persistent state: two new files under `state/local-verify/` (registry category with retention; backup-excluded).
- Timing: one tick a minute (shared cadence with the lead half); one GET to the lead per tick only while a skew is live; one POST per attempt record; one restart per repair.
- **Operator surface (Mobile-Complete):** the operator's only actions remain ack and manual lift (PR 1). The repair itself asks nobody. The `steward` field in peer-status gives the agent the words for "why did this machine restart by itself"; the awareness entry tells it where.

## 6b. Operator-surface quality

No operator surface file is touched — not applicable.

## 6c. Delight the user

No screen a person sees is touched — not applicable.

## 7. Multi-machine posture (Cross-Machine Coherence)

- Pending repair + local attempt log: **machine-local**; `machine-local-justification: physical-credential-locality` (a staged install on this machine's own shadow directory and its verifier-role config bit; a copy on another machine describes nothing real). Excluded from backup. The lead's row (unified, PR 1) carries every record the pool needs.
- Repair decisions: one machine acts only on itself; the lead holds the budget pool-wide.
- Alarms: none new; the lead alarms (one voice).
- Generated URLs: none. User-facing notices: none.

## 8. Rollback cost

Revert the PR, or `monitoring.localVerify.selfHeal.enabled=false` (stops both halves). A pending repair file left behind is inert without the steward; an install already staged is handled by the ordinary restart handshake and rollback path. The `stewardRestart` flag in a persisted deferral is ignored by older code (the parser keeps unknown fields out). No data migration.

## Class-Closure Declaration

- **Defect class:** `unbounded-self-action` (a self-triggered loop: install → restart → re-check → possibly re-fence → install).
- **Closure:** `guard` — `src/testing/selfActionRegistry.ts#lineStewardRepair` (`@self-action-controller: line-steward-repair`), enforcement `gate` (the self-action convergence suite runs the fixture under pressure).
- **How caught (convergence):** steady-state bound: an episode is charged at most its budget (2) inside the spacing, then the 60 min / 4 h / 24 h rungs (settling brake); the lead's `flapping` / `lead-unstable` / `permanent-failure` breakers stop the controller until a person acks (breaker); three agreeing beats are required before any action (dwell), so an oscillating lead produces no install at all; the restart posture survives pressure because the failure count and the last attempt time are durable (the lead's row + the local log), so a restart cannot re-open the budget.

## Tests

- Unit: `tests/unit/line-steward-peer.test.ts` (24: standby on the lead; components-unavailable and nothing-to-do with no pause; three agreeing beats, flapping lead never installs; the full skew sequence reserve → install → lift inside the committed restart → post-boot ok; fences first for manual/unknown; own memory hold; lead-update-pending then heal to the running version; idle point with drain wait and release after the bound; failed install and applier-busy; budget, rungs, breaker + ack, local fallback budget one; uncommitted restart rolls back; lead left target → superseded; lifted but unequal → re-fence; fence-only repair without install; lead-row-missing wait; sequence numbers across a restart; post-boot re-check when the lead's block arrives late; the committing process never re-checks itself; pause released on standby / fence / breaker; restart held past the bound gives the line back; applier-busy reuses one reservation with 1/2/4 min backoff; a failure past the budget carries `rung: daily`; the agreeing-beats window with a 300 s tick; non-repairable cause alarm-only), `tests/unit/AutoUpdater-steward-restart.test.ts` (5: cooldown bypass for steward only; holds still hold with the flag persisted and kept on retry; an active session defers with the flag kept; the committed listener runs before the request file and a throwing listener never stops the restart; `applyExactVersion` with the flag), `tests/unit/localVerify/LocalVerifyService.test.ts` (+1: the steward pause closes new starts through the same seam and a throwing pause never pauses).
- Integration: `tests/integration/line-steward-routes.test.ts` (+2: no peer half without the seams and standby on the lead with `steward` in peer-status; a real lead identity's signed block through the registry → admission closed via the service seam → drain → install with the steward's reason → pending record on disk and in peer-status).
- E2E: `tests/e2e/line-steward-lifecycle.test.ts` (+1, two instances over real HTTP with real identities: the lead's probe opens the skew row; the peer waits for the drain with admission closed; the reservation reaches the lead signed BEFORE the install; the committed restart marks the repair; the same home restarts on the lead's version, re-checks, reports `repaired-match` to the lead, and the lead closes the row with no alarm ever sent; the reservation is asserted on the lead's row at the moment the install starts).

## Second-pass review

Independent reviewer subagent (fresh context, read the diff, the spec's Part B and this artifact), 2026-11-28 22:21 PST: **Concern raised** — nine findings, two blocking: (1) the post-boot re-check ran once at the first tick, so a lead block arriving later left a committed repair wedged as `restart-pending`; (2) the admission pause stayed on across every wait that was not the repair itself (`standby` after a lease takeover, a fence, a breaker, a held restart past the bound). Should-fix: the `stewardRestart` flag was dropped at the active-sessions deferral site; failed outcomes carried no `rung`, so the lead's permanent-failure breaker could never trip; the agreeing-beats window assumed a 60 s tick; `drained()` missed `starting` and the foreign suite holders; applier-busy retries posted a fresh reservation each time; a dead `changed` branch; the E2E asserted reservation-before-install by record order only. All nine folded in this revision (re-check every tick keyed on the process boot id; pause released in `waiting()` for every non-repair code and past the hold bound; flag at all three deferral sites with a blocking-session test; `rung` on failed outcomes; window scales with `tickMs`; `LocalVerifyService.drained()`; one reservation per attempt with 1/2/4 min backoff; `changed` compares the last failed attempt's target; the E2E captures the lead's row inside the install). Verified correct by the reviewer: the target is always the accepted signed block's version; holds and dampener stay on the steward path; the committed listener wraps both restart sites after holds and window; the episode id is the lead's; sequence numbers continue from the local log; rollback on an uncommitted boot; the steward pause fails open. Resolution: **concur after folds** (author re-ran all three tiers green).

Fresh independent reviewer subagent (no author context), 2026-11-29 04:31 PST, on the two verify-line fix commits 5330ccf0d and 704b5863f against the whole PR: **Concur.** Checked that the DegradationReporter.report call matches `DegradationEvent`, that the AutoUpdater `@silent-fallback-ok` claim is true (the caller receives `{ ok: false, reason, detail }`), that the moved Lookup-details text is identical to the removed row, that the ladder's event names are really emitted to `.instar/logs/local-verify.jsonl`, and that `signedCapable` lists all four signed-read kinds with `lineEpisodes` false for a stand-in server that never serves it. One minor finding, folded: the ladder's `healed` metric now counts only `skew-closed` rows with `outcome: re-admitted` (a `cleared-externally` close is not a heal).

**Reviewer:** independent reviewer subagent (fresh context, read-only), 2026-11-28 22:21 PST (main code, nine findings folded) and 2026-11-29 04:31 PST (verify-line fixes, concur)

## Third pass: verify-line fixes (2026-11-29 02:55 PST)

The M5 run of #4102 (head aed4ead07 on base 98a22fea, 02:37:54) failed three whole-tree rule tests, all caused by this change:

1. `tests/unit/claude-md-core-headroom.test.ts`: the Registry First row added for test machines was 529 characters, over the 400-character core row limit. It is now a short row (232 characters) ending "(→ Lookup details)", and the full text moved word for word to the Lookup details table (a reference file, outside the always-loaded core).
2. `tests/unit/no-silent-fallbacks.test.ts`: two catch blocks were new heuristic hits. The line-steward start failure in `src/commands/server.ts` now reports through `DegradationReporter` (feature `line-steward`, with the impact stated), because a steward that fails to start leaves a real degraded state. The `applyExactVersion` catch in `src/core/AutoUpdater.ts` is tagged `@silent-fallback-ok` with its reason: the failure is returned to the caller as `{ok:false, reason, detail}` and kept in `lastError`, so nothing continues on degraded data. Per-file counts are back to the merge base's (server.ts 48, AutoUpdater.ts 3).
3. `tests/unit/feature-ladders-coverage.test.ts`: the spec names the ladder `monitoring.localVerify.selfHeal`, but no entry existed. An entry was added to `src/data/feature-ladders.json` (disposition ladder, final default-on, risk sensitive, flag `monitoring.localVerify.selfHeal.enabled`; dev and fleet rungs measured on `skew-closed` (ran) and `steward-boot-mismatch` (harm) rows in `.instar/logs/local-verify.jsonl`; plan text per the spec's Maturation plan). The registry parses, and the coverage, sensitivity and fleet-rung checks pass when evaluated directly.

No behaviour of the steward changed. Over-block / under-block / interactions: none new. The only runtime difference is one DegradationReporter event when the steward fails to start.

## Fourth pass: signed-read status expectations (2026-11-29 03:45 PST)

The M5 run of 5330ccf0d (base 7fe01c988, 03:37) passed unit and e2e and failed three tests in `tests/integration/pool-reads-signed.test.ts`: `GET /pool/signed-reads` now lists the `lineEpisodes` signed-read kind in `signedCapable` (false there, because that file's stand-in server does not advertise its verb), and three exact-object expectations did not include it. The three expectations now include `lineEpisodes: false`, with a comment. `bearerFallbackNeededBy` is unchanged because `lineEpisodes` is never a bearer-fallback kind. Reproduced and fixed on a merge of the head with main 7fe01c988 on the Laptop: the file 13/13, and with `line-steward-routes.test.ts` 32/32. Test-only; no runtime change.

### Merge-main review (2026-11-29 07:03 PST)

**Reviewer:** independent reviewer subagent (fresh context, read-only) on head 78e4a3468 = ee2b584b1 + main 895ec08e8 (which landed #4116, the peer drain). Verdict: **Concur with the merge.** Summary of what was checked:

CONCUR with the merge (PR #4102, head 78e4a3468 = ee2b584b1 + JKHeadley/main 895ec08e8 incl. #4116 peer drain).

1. Conflict resolution — src/data/feature-ladders.json: both appended entries kept in order
   (main's `multiMachine.deferRoleRestartOnSelfLapse`, then the PR's `monitoring.localVerify.selfHeal`);
   file parses (263 entries, no duplicate ids). No conflict markers anywhere in src/tests/docs
   (the three `=======` lines found are test fixture content already on main).

2. Semantic interactions checked in the auto-merged shared files — no conflicts:
   - LocalVerifyService.ts: PR adds setStewardPause()/drained()/stewardPause fold into notePause() + the
     `st.enabled === false` peer skip; main adds peerDraining()/peerDrainView()/peerDrainStatus(), the drain in
     busy() and slotBusy. Different members, no double definition. drained() intentionally excludes the pause and
     the drain (a drained machine is idle, so the steward can still repair it). slotBusy = notePause() || drain,
     so a steward pause and an owner drain both stop the coordinator offering work — consistent.
   - peer.ts PeerStatus: PR adds `enabled?`, main adds `draining?` — distinct fields, both present.
   - lineStewardRoutes.ts extended GET /local-verify/peer-status spreads the service's peerStatus() first; the
     steward's selfExtension() keys (enabled, serviceBuilt, bootedAt, liftedAt, fences, unknownFence, verifier,
     quiesced) never shadow slotBusy/draining/inFlight, so the drain still shows through the steward's answer.
   - Route registration (routes.ts ~20495-20518): steward routes registered once, before registerLocalVerifyRoutes;
     main's `helperBusy` option landed inside the same registerLocalVerifyRoutes call. Steward paths
     (/local-verify/peer/fence, /peer/probe, /skew, /out-of-line, /updates/apply-exact) do not collide with
     /local-verify/peer-drain (GET+POST). Coordinator's peer loop (LocalVerifyService ~3216-3225): the PR's
     enabled===false skip sits before the slotBusy check; no reorder of main's logic.
   - HelperService.ts, localVerifyRoutes.ts: main-only changes (busyNow(), drain refusals, drain routes); PR untouched.
   - AgentServer.ts: PR adds the `lineSteward` option/wiring; main's hunks are desktop/conversation-graph only.
   - selfActionRegistry.ts: PR adds `lineStewardRepair`; main adds `roleRestartDeferral` — distinct ids, each
     registered once in SELF_ACTION_CONTROLLERS (no drain controller on main).
   - state-coherence-registry.json: main adds `local-verify-peer-drain` (peer-drain.json); PR adds three
     steward categories (skew/line-episodes/peer-fences/steward-*.json). 204 entries, no duplicate categories;
     the 3 duplicate paths found pre-exist on main.
   - scaffold/templates.ts: PR-only rows (out-of-line registry row); main did not touch it.
   Observation (not a blocker, not merge-induced): peerDrainStatus() labels any notePause() truth as
   'restart-pause', so a steward pause reads as "restart-pause" in the drain answer. Acceptable (a restart is what
   the steward is about to do), but the label could name the steward.

3. git diff main...HEAD: 74 files (+10454/-86) in src/tests; merge commit touched the shared files above plus
   main's evidence/decision records. 

4. Results on the merged tree (NODE_ENV=test, one fork, INSTAR_LINT_CONCURRENCY=2):
   - tsc --noEmit -p tsconfig.json: exit 0, 0 diagnostics.
   - unit: local-verify-peer-drain (15), localVerify/helper/helperService (61), localVerify/LocalVerifyService,
     localVerify/peerVerifier — 4 files, 414 tests passed.
   - unit steward: line-steward-fence-store (16), -lead (23), -peer (24), -verifier-advert (16),
     AutoUpdater-steward-restart (5) — 5 files, 84 passed.
   - integration (vitest.integration.config.ts): line-steward-routes (19), local-verify-peer-drain-route (6) — 25 passed.
   - e2e (vitest.e2e.config.ts): line-steward-lifecycle (4), local-verify-peer-drain-lifecycle (1) — 5 passed.
   Note: the helper unit test lives at tests/unit/localVerify/helper/helperService.test.ts, not tests/unit/.
