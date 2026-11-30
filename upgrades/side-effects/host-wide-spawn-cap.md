# Side-Effects Review — Host-wide spawn cap: one number per machine (PR A of CMT-2076)

**Version / slug:** `host-wide-spawn-cap`
**Date:** `2026-11-29`
**Author:** `echo (Scaling the Test Line, topic 145097)`
**Second-pass reviewer:** `independent reviewer subagent (response appended)`

Spec: `docs/specs/host-wide-spawn-cap.md` (converged at round 6 of 6, approved 2026-11-29 06:24 PT; ELI16 `docs/specs/host-wide-spawn-cap.eli16.md`; report `docs/specs/reports/host-wide-spawn-cap-convergence.md`). This PR is the D1 half (shared number, ceiling, quarantine, reserves, pressure, surfaces, migration); PR B (D2: reply-lane rule, capacity-hold notice on three channels, Telegram server-side retrier) follows on Monday as agreed with the Chief of Staff (f5680e42).

## Summary of the change

Tier 2 (fleet-wide admission semantics; ~14 files, ~1,300 LOC incl. tests; spec review 6 rounds; 1 gate attempt so far). Every process that builds the primary host semaphore now declares the cap it RESOLVED (env > config > default, with the tier recorded as `source`) into `~/.instar/host-spawn-caps.json`, a sibling of the holders file written only under the holders lock, and enforces `min(ceiling, max(live configured declarations))` on every acquire, with the ceiling `clamp(floor(totalmem × 0.5 / 400 MiB), 4, 64)` (fallback 8) taken as the MIN over live rows and the optional operator ceiling (`~/.instar/host-spawn-ceiling.json`). A default-source row never sets the number. Reserves are the MAX over live declarations, clamped per acquire to the effective cap and the `reserveShare` operating point. Pressure samples from the server's native memory-pressure reader ride the row; `warn`/`critical` (per-row 2-of-3, worst live server) freezes background admission only. A corrupt holders file is never read as empty: refuse `holders-unreadable`, write the recovery marker (participants captured first), quarantine the file (≤ 3 copies), then refuse every admission `recount` until each participant has re-asserted its holders or died. New: `tryAcquire()` with reasons, `heartbeatAll()` (one lock entry per tick), `declare()/undeclare()`, `notePressureSample()`, `sharedView()`, `peek().holdersUnreadable`, `setOperatorCeiling()`; `GET /spawn-limiter` lock-free with the host view; `PATCH /spawn-limiter` with the acceptance matrix; server boot wiring (declaration heartbeat, audit sink `logs/spawn-cap.jsonl`, pressure feed); config defaults + types (`sharedCap`, `declarationHeartbeatMs`, `reserveShare`, `interactiveTurnWindowMs`); ladder entry (finished form); awareness entry; four state-registry rows.

Files: `src/core/hostSpawnDeclarations.ts` (new, pure), `src/core/hostSpawnSemaphore.ts`, `src/core/hostSpawnBoot.ts` (new: the server-boot wiring, kept out of `server.ts` because that file's start function sits at the type checker's control-flow-analysis size limit — the merge with main after #4102 tripped TS2563 with the wiring inline), `src/commands/server.ts` (three one-line calls), `src/server/routes.ts`, `src/config/ConfigDefaults.ts`, `src/core/types.ts`, `src/data/feature-ladders.json`, `src/data/awareness/host-wide-spawn-cap.md`, `src/data/state-coherence-registry.json`, tests (3 unit files new, 1 unit edited, 1 integration new, 1 e2e new), `upgrades/next/host-wide-spawn-cap.md`.

## Decision-point inventory

- `HostSpawnSemaphore.tryAcquire` admission predicate — modify — the cap and reserves it enforces come from the host view (effective cap, host reserves) instead of the own values; adds `pressure-frozen`, `holders-unreadable` and `recount` refusals.
- `readHolders` corrupt-file handling — modify — corrupt ⇒ refuse + quarantine (was: empty set).
- Recount barrier (`recountBarrier`) — add — refuses every admission while a quarantine window is open.
- `PATCH /spawn-limiter` acceptance matrix — add — who may lower/clear the host ceiling.
- `spawnCapSaturated` reader (machine-load) — modify — an unreadable holders file reads as saturated.
- Reply-lane rule, capacity-hold notice, retrier — pass-through — unchanged in this PR (PR B).

---

## 1. Over-block

- A process whose caps file is unreadable keeps the last known good shared max for 10 min, then falls to its own value: a peer with a larger number may then be refused slots it would have had — the D1.4 fail direction (never the incident's starvation shape: its own number is honoured, not a smaller peer's).
- While a recount window is open EVERY admission is refused, including replies, until every live participant has re-asserted (one lock entry each, so on a healthy host milliseconds; a paused participant can hold it for up to the holders' 5-minute stale bound after it dies, or until it re-asserts). Named limit in the spec (D1.1); the capacity notice (PR B) covers the person.
- Under `warn`/`critical` pressure new background helpers are refused even if free slots exist — the spec's intended behaviour (a host under pressure never grows its background load).
- A bearer that tries to raise or clear the operator ceiling is refused 403: by design only the operator session raises the host.
- A process that has NEVER read the ceiling file successfully and meets a damaged one runs at the range floor (4) until an operator-session PATCH rewrites the file; a process that had read it keeps the last known value. Both are the spec's fail-downward rule (D1.2); the floor is loud (`ceilingSource: 'floor-unreadable'`, `effectiveCapSource: 'ceiling-unreadable'`, an audit row, the file copied aside and left in place).
- The recovery slot (`workAdmission.ts`, cap 1, no declarations): after ITS holders file is quarantined, every contender is refused until the holders stale bound (5 min) passes — there is no declaration to re-assert against, so time is the only closing path. One recovery at most waits five minutes after a corrupt record.
- A dead participant in a recount window keeps its charge until the holders stale bound has passed since its last heartbeat (its `claude -p` children can outlive it), so a crash during a window holds admissions for up to five minutes.
- After a caps-file self-heal the last-known-good max bridges for two heartbeats; if the peer whose number set the max really is gone, the host runs two minutes at the old (higher) number — a bound above a smaller own value, never above the ceiling.

## 2. Under-block

- A process on an OLDER version neither declares nor reads the shared number, so a host is only as protected as its weakest process; status reports it as a holder without a declaration (`effectiveCapSource: 'shared:uncertified'` lands with the certification surface in PR B; this PR exposes `declarations`/`setBy` so the gap is visible). The spec's rollout rule (a common per-host stopgap until a 24 h soak) covers the window.
- The ceiling is per home directory, not per machine (two instar users on one machine each compute the full ceiling); named limit, `ceilingScope: 'per-user-home'`.
- Same-user processes can write every file; the design defends against mistakes, not a hostile same-user process (trust boundary stated in the spec).
- A declaration row written in the same millisecond as a quarantine marker does not count as a re-assert (strict `>`); the participant re-asserts on its next lock entry, so this costs one more refused acquire at most.
- A kill-switched process (`enforces: 'own'`) enforces min(ceiling, own) in every branch, including the unreadable-caps path (round 2 found the last-known-good max overriding it there).
- An unreadable caps file: a `stat` failure other than ENOENT (the EPERM bursts this machine shows under `~/Documents`) is the unreadable path (last-known-good, then own), never "no peers declared"; under the lock the file is quarantined (`.corrupt-<ts>`, ≤ 3) and rewritten with the own row, audited `spawn-cap-file-quarantined file:'caps'`; a heal whose rename fails is audited once (`spawn-cap-declarations-heal-failed`) and retried only after a backoff of 1, then 2, then 4 minutes, then every 5 minutes (the spec's brakes; reset by the first successful read, whoever healed the file), so a spawn fan-out never turns the retry into a per-acquire loop. What this PR does NOT do: raise a Needs-you item for a caps file that stays unhealable past the 10-minute last-known-good window — the process then runs at its own value and says so (`own:unreadable`); the item rides the machine-care surfaces that PR B adds (tracked under CMT-2076, PR B scope, not a deferral past it).
- `release()`, `heartbeatAll()` and `declare()` on a corrupt holders file quarantine it (lock held) and return instead of throwing — the pre-PR contract (never throw) is kept for `SpawnCapIntelligenceProvider`, `grokSpawn` and `workAdmission`; the grants they still hold are re-appended on the next lock entry.
- The loopback test for a bearer lowering (`req.ip` loopback, no forwarding header) would read a header-stripping LOCAL reverse proxy as loopback; that bearer can only LOWER, and already holds the full API, so the exposure is the same as any bearer call on the machine.
- Pressure samples ride the row on the heartbeat AND the row is pushed at once when the tier changes (`notePressureSample` returns the change; the server's sampler calls `declare()`); same-tier samples are kept at 5 s spacing (below the 15 s sampler cadence) so timer jitter cannot cost the 2-of-3 quorum.
- Refusals are counted per `${lane}:${reason}` (`refused` on `/spawn-limiter`) and audited one row per key per 60 s (`spawn-cap-refused`) — the per-shed refusal evidence the state registry names, bounded.
- `compactRows` drops `foreign-dead` rows without the `df` gate: a dropped row can only LOWER the max (safe direction); a foreign live pid is counted whatever the hostname.

## 3. Level-of-abstraction fit

The number lives at the exact layer that enforces it: the semaphore's acquire path, under the lock it already holds, reading a sibling file it already knows how to write atomically. Nothing new is decided above it (no new sentinel, no LLM); the route is observability plus one operator lever. The pure computation (`hostSpawnDeclarations.ts`) is import-free so the Stage-B certified set is not widened by a monitoring import.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] Yes — but the logic is a deterministic safety floor, not a brittle content judgement: it counts live processes and declared integers under a hard memory ceiling. This is the same class as the existing cap (`forkbomb-prevention-simple.md` §D-CAP), and every new refusal is in the safe direction (refuse a slot, never admit above a number the host cannot verify). No LLM output is parsed; no free text is trusted (every file-sourced string is bounded at parse and clamped at the route).

## 4b. Judgment-point check (Judgment Within Floors standard)

The fixed limits (0.5 memory share, 400 MiB per spawn, 4..64, fallback 8, 64-row bound, 30–300 s heartbeat, 0.5 reserve share) are declared in the spec's `## Decision points touched` as judgment-candidates with floors and arbiters (`operatorCeiling` downward, `reserveShare`, `declarationHeartbeatMs`); the invariants (never above the ceiling, never counting from an empty read, a dead pid leaves the max at once) are classified `invariant` with their basis. No competing-signals point is decided by a static heuristic: the one place two signals meet (a stale-live declarer that still owns holders) is resolved in the conservative direction (stays in the max).

---

## 5. Interactions

- **Shadowing:** the own `clampInteractiveReserves` at construction still runs (the own reserve request); the per-acquire host clamp supersedes it only when `sharedCap` is set. The recovery-slot semaphore (`workAdmission.ts`, `cap: 1`, no `sharedCap`) is unchanged except that a corrupt record now refuses and quarantines instead of counting from zero (tested).
- **Double-fire:** the declaration heartbeat and the holder heartbeat are one timer and one lock entry (`heartbeatAll`); the audit `spawn-cap-effective-changed` is debounced to one row per 60 s; once-per-key audits are LRU-bounded (256).
- **Races:** all caps-file reads and writes happen under the holders lock; lock-free readers (`peek`, `status`, `/spawn-limiter`, the load sampler) read a cached parse keyed on (mtime, size, inode) and never rename or write. The marker is written before the holders rename, so a crash between the two leaves a window, never a lost barrier.
- **Feedback loops:** the pressure tier is the OS's native reading, never the composite load verdict (which folds in `spawnCapSaturated`), so the freeze cannot feed itself.

## 6. External surfaces

- `GET /spawn-limiter` gains fields (additive; existing fields keep their names; `cap` is now the effective cap; `ceilingSource` may read `floor-unreadable`, `ceilingUnreadable: true` and `operatorCeiling.unreadable: true` flag a damaged ceiling file, `refused` carries the per-lane/per-reason counters). `PATCH /spawn-limiter` is new (bearer + loopback + agent header lowers; operator session lowers/clears; tunnel bearer 403). New env: `INSTAR_HOST_SPAWN_SHARED_CAP=off` (kill switch, any process); `INSTAR_AGENT_ID` / `INSTAR_PROJECT_NAME` name a non-server process's declaration when set. `/health` and `/capabilities` are unchanged in this PR (named in the spec for the D3 surfaces; `/capabilities` gets its spawn section with PR B's status work — tracked in PR B's scope, not deferred past it).
- Three new host files under `~/.instar/` (caps, ceiling, recount marker) and `logs/spawn-cap.jsonl` under the agent state dir — registered in the state registry with retention.
- Mixed versions on one host: older processes ignore the caps file; a holder without a declaration is visible in `declarations` vs `liveHolders`.
- **Operator surface:** the ceiling is lowered by a bearer from the machine or by the console PIN session through the tunnel (phone-completable via the console machine care page); the machine-care page row and the `/mobile/machine-care` control land with PR B's surfaces, so this PR's phone path is the console PATCH with the PIN session, tested row by row.

## 6b. Operator-surface quality

Not applicable: this PR changes no dashboard renderer, approval page or form. (PR B adds the machine-care row.)

## 6c. Delight the user

- Screenshots: no visible change — this PR touches no screen a person sees; the console row comes with PR B.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**machine-local BY DESIGN** — `machine-local-justification: hardware-bound-resource` (the spec's §Multi-machine posture): the number bounds the LLM subprocesses of ONE machine against THAT machine's memory; replicating it would make one machine's limit another's. The pool view is proxied-on-read: the effective cap and its source ride each machine's machine-care pool row (PR B adds the field to the pool body; this PR's `/spawn-limiter` is per machine). No user-facing notice is emitted by this PR (the capacity-hold notice is PR B's, one-voice gated through the deterministic system-template sender); no durable state strands on topic transfer (host files describe processes, not conversations); no URLs are generated.

**Status surfaces:** `GET /spawn-limiter` — this machine only; a dark holder (a process without a declaration) is shown by `liveHolders` exceeding what `declarations` account for and will carry `shared:uncertified` in PR B; machine-local detail is the same route.

## 8. Rollback cost

- **Hot-fix release:** revert the PR; or set `intelligence.spawnCap.sharedCap: false` on an agent (it then enforces its own value and declares `enforces: 'own'`), no restart of peers needed.
- **Data migration:** none needed; the caps and marker files are recreated lazily and can be deleted (deleting the caps file outside a recount window is harmless; the barrier lives in the marker). The ceiling file is an operator setting, re-entered after a rebuild.
- **Agent state repair:** none.

## Class-Closure Declaration

The class is "two processes on one host enforce different numbers against one shared holders file". Every instance in the tree is the primary semaphore built through `configureHostSpawnSemaphore`/`getHostSpawnSemaphore` (server boot, `SpawnCapIntelligenceProvider`, `grokSpawn`, the feedback executor's capacity read). The SERVER configures it with the agent's id and version; every OTHER process (a CLI, a job, a helper that reaches `getHostSpawnSemaphore()` without `configureHostSpawnSemaphore`) gets the DEFAULT shared deps from the lazy getter — agent id from `INSTAR_AGENT_ID` / `INSTAR_PROJECT_NAME` / the agent home's directory name, version from the nearest `instar` package.json — so it reads the shared number and declares on its first admitted acquire with `source: 'default'` (a default-source row never sets the number) — unless `INSTAR_HOST_SPAWN_MAX` is set in its environment, in which case it declares `source: 'env'` and that value counts for the host (clamped to the ceiling): the one way a non-server process raises every agent on the machine, by the spec's env-is-configured rule. The first review found the lazy getter carried no shared deps (the 8-vs-14 starvation shape persisted for current-version CLI/helper processes); fixed and pinned by test (`host-spawn-semaphore-review-folds` §3). `INSTAR_HOST_SPAWN_SHARED_CAP=off` is the env kill switch for any process (`own:kill-switch`). The recovery slot (`workAdmission.ts`) is a different instance by design (cap 1, its own file) and is pinned by test.

## Second-pass review

**Round 1 (independent reviewer subagent, fresh context, read-only; 2026-11-29 07:29 PT): "Concern raised"** — 3 BLOCKING, 6 MINOR, all folded before the trace:

1. BLOCKING — a heartbeat tick stamped `holdersAssertedAt` without re-appending the holders the quarantine lost (repro: A 4/4, corrupt, B refused, A's timer fires → 5 against 4). Folded: `reassertGrants()` runs on EVERY lock entry (acquire, release, heartbeat, declare, barrier) before the row is stamped; test `host-spawn-semaphore-review-folds` §1 drives the heartbeat path.
2. BLOCKING — an unreadable ceiling file read as "no override" (fail upward to 64). Folded: last known value stays; cold start at the floor 4 with `floor-unreadable` / `ceiling-unreadable`; bytes copied aside under the lock, file left in place; route flags `ceilingUnreadable`; §2 tests incl. the second cold process and the operator overwrite.
3. BLOCKING — the Class-Closure claim was false: the lazy getter carried no shared deps, so CLI/helper processes kept the own cap. Folded: `defaultSharedCapDeps()` in `buildSingleton`; env kill switch; §3 tests; Class-Closure paragraph rewritten.
4. MINOR — dead participant settled at once (spec: after the holders stale bound). Folded + quarantine test updated.
5. MINOR — corrupt caps file: no quarantine, no heal, EPERM stat read as absent. Folded: `capsStatKey` throws on non-ENOENT; `healCapsLocked()`; two-heartbeat last-known-good bridge; §5 tests.
6. MINOR — `release`/`heartbeatAll`/`declare` threw on a corrupt holders file. Folded: never throw; §6 test.
7. MINOR — pressure samples only on the heartbeat, 15 s dedupe at a 15 s cadence. Folded: 5 s spacing, tier change pushes the row; §7 test.
8. MINOR — refusal rows/counters and the env rollback lever were claimed, not implemented; lane lost on re-assert. Folded: `refusedCounts()` + debounced audit, `INSTAR_HOST_SPAWN_SHARED_CAP=off`, lane carried in `grants`; §8 test.
9. MINOR — artifact silent on the recovery-slot over-block and the local-proxy loopback case. Folded in §1/§2.

Also found while folding: `host-semaphore-core.test.ts` pins the module's export list and had been red since Increment 1 (five added exports); updated with the additions named.

**Round 2 (fresh reviewer on the folded tree, 07:53 PT): "Concern raised"** — 1 BLOCKING, 4 MINOR, all folded:

1. BLOCKING — the acquire path re-asserted the lost grants in memory but did not WRITE them before a `recount` refusal, so an owner whose next lock entry was an acquire (not the heartbeat) still left the file short while its row said "asserted" (repro: A 4/4, corrupt, B refused, A acquire → recount with no file, B admitted → 5 against 4). Folded: `tryAcquire` writes when the re-assert appended anything, before the barrier and the row; test §1 adds the A-first case.
2. MINOR — the kill switch was overridden in the unreadable-caps branch (last-known-good max). Folded: `enforces: 'own'` → min(ceiling, own), `own:kill-switch`, in that branch too; test.
3. MINOR — the heal was retried on every acquire; the artifact claimed a per-minute brake. Folded: 1/2/4-minute backoff in `healCapsLocked`, reset on success; sentence corrected; test.
4. MINOR — a fresh marker written over an unreadable marker file omitted the own pid, so with no live peer rows it closed at once. Folded: own pid pushed as in `quarantineHolders`; test.
5. MINOR — Class-Closure said a lazy process always declares `source: 'default'`; with `INSTAR_HOST_SPAWN_MAX` set it declares `env` and sets the number. Sentence corrected.

**Round 3 (fresh reviewer on the round-2 folds, 08:00 PT): "Concur with the review"** — all five round-2 folds verified at the code level; both round-2 repros now hold the cap (4 against 4; kill switch 6/`own:kill-switch` with the caps file unreadable). Two non-blocking notes: N1 the brake ladder capped at 4 min and reset only on this process's own heal (spec: 1, 2, 4, then every 5 min; episode ends on the first successful read) — folded (5-minute step; reset in the successful read path); N2 in the unreadable-caps branch a kill-switched process bound by an unreadable ceiling is labelled `own:kill-switch` where the readable branch would say `ceiling-unreadable` — the VALUE is identical (min(ceiling, own)); the kill-switch label is kept on purpose so the rollback lever reads as engaged. Post-review mechanical fixes: (a) merge of main a67a11ef6 (after #4102): two last-array-entry JSON conflicts (feature ladder, state registry), both sides kept, files validated; (b) the merged `server.ts` tripped TS2563 (function too large for control-flow analysis) with the inline wiring, so the wiring moved to `src/core/hostSpawnBoot.ts` and the server now calls `wireHostSpawnSemaphore`, `spawnCapSaturated`, `feedSpawnCapPressure` (net −4 lines in server.ts; behaviour identical; stage-B, dark-gate and no-silent-fallbacks rule tests green, tsc clean); (c) the pre-push gate flagged `new URL(import.meta.url).pathname` in the lazy version reader (breaks on a project path with spaces); replaced by `fileURLToPath`, no behaviour change, fold tests re-run green (17). Review files: round 1 `review-spawncap-prA.md`, round 2 `review-spawncap-prA-r2.md`, round 3 `review-spawncap-prA-r3.md` (session scratchpad; the substance is recorded above).
