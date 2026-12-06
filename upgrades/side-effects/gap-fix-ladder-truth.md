# Side-Effects Review — The feature ladder tells the truth about gap fixes

**Version / slug:** `gap-fix-ladder-truth`
**Date:** `2026-12-05`
**Author:** `echo (session echo-gap-fixes-ladder-pr, CMT-2799)`
**Second-pass reviewer:** `independent reviewer subagent (see Second-pass review)`
**Change class:** `Change class: capability — ladder: entry: maturation.ladder`

## Summary of the change

Tier 2, spec `docs/specs/gap-fix-ladder-truth.md` (converged in 6 rounds, the Tier 2 cap). Three corrections to the maturation ladder plus a commit check:
- `src/monitoring/MaturationLadder.ts`: `flag.unset` (off, on, dev-gated) read in both the live and the shipped read; a `requires` parent read by its own entry's `unset`, else the dev gate when registered, else explicit true only; `flagMissing` false for `off`.
- `src/monitoring/MaturationLadderService.ts`: the saved state file, raw values and `rawChanged` on `rung-observed` rows, the silence clock (`noEvidenceSince`, `lastRunAt`), `silent` / `stale` on each feature, three new counts, `stuck-blind` from the clock, and the raise pass (harmed first, then ready, not-started and silent round-robin; silent under `maturation-silent:<id>` with its own cooldown and optional `silentTopic`; no not-started raise for a preference-off, code-advanced entry).
- New `src/monitoring/MaturationLadderState.ts`; `src/monitoring/LadderEvidenceReader.ts` marks cut readings; `src/server/AgentServer.ts` passes `silentTopic` and the state file; `src/server/maturationBoardRoutes.ts` carries `silent` in ladder facts; `src/testing/selfActionRegistry.ts` describes the new raise bound.
- `src/data/feature-ladders.json`: twelve new rows; `unset` on 101 entries (60 off, 24 dev-gated, 17 on: the twelve new rows and the 90-entry audit below, which includes the eight confirmed, less local-verify-likely-failing-first, modelled as a stage value); `local-verify-likely-failing-first` modelled as a stage value.
- `src/data/state-coherence-registry.json`: `maturation-ladder-state`. `src/data/awareness/maturation-ladder-silent.md`.
- New `scripts/lib/config-read-scan.mjs` and `scripts/lint-unladdered-code-default.mjs` (in the `lint` chain and `tests/unit/lint-chain-completeness.test.ts`).

Proportion: Tier 2; about 1,000 lines of code and tests plus registry data; 6 spec rounds (at the cap).

## Decision-point inventory

- Reading an unset plain switch (`readFlag`) — modify — reads the declared `unset`.
- When a feature is silent (`silenceOf`) — add — advisory state, no authority.
- Which features are raised and in what order (`raise()`) — modify — a record, beacon off, five per pass.
- Whether an added config read blocks a commit (`lint-unladdered-code-default`) — add — commit and PR check.

---

## 1. Over-block

Only the lint blocks. It blocks a read it traced to the agent config (a `liveConfig.get` path, a trusted property root, or a `config` binding typed as the agent config) whose path has no ladder row, is not dev-gated and is not a key `ConfigDefaults` sets. A legitimate new feature written that way is blocked until it gets a row or a `// ladder:` / `// ladder-exempt:` line: that is the intent. A read on an unrelated object named `config` with no agent-config type is not traced, so it only advises (tested with paired fixtures). November backtest: see Evidence pointers.

## 2. Under-block

The lint only advises on reads through parameters, accessors and values passed between functions (for example `opts.retention?.enabled === true`), so a new opt-in written that way passes with a printed advisory; the change's reviewer sees it. Five of the nineteen cited sites are of that shape. A typed flag accessor would close this; recorded as an option for Feature Maturation. The silence alarm does not see a rare feature whose evidence writer broke (it reads healthy `no-opportunity`), nor a feature silent only on a standby (shown on the pool board, not raised).

## 3. Level-of-abstraction fit

The ladder stays the place that reads rungs and raises; this change makes its readings truthful and adds one raise reason through the existing raise path. The lint sits next to the existing coverage ratchet and `lint-dev-agent-dark-gate.js`, sharing `DEV_GATED_FEATURES`; it covers the part of `src/` those cannot see (code-level defaults).

## 4. Signal vs authority compliance

- [x] No — the ladder changes produce signals (an advisory route field and commitment records) consumed by the review.
- The lint holds commit-time authority, on enumerable facts only: a traced path either equals a registry id, flag path or alias, or it does not; a named entry exists and covers the path, or it does not. Where the scanner cannot tell whether a read is a config default, it advises and people decide. Same shape as `lint-dev-agent-dark-gate.js` assertion C. It never touches a running agent.

## 4b. Judgment-point check

No new static heuristic at a competing-signals point. The silence window is a floor (the feature's own longest `ran` window) with the receiving review as arbiter, declared in the spec's Decision points touched.

## 5. Interactions

- **Harm watch:** a rung change whose raw values are unchanged (this release's new readings) arms no watch; a previous record without raw values counts as unchanged. Replayed audit rows written by older builds still arm as before (`rawChanged` absent).
- **D7:** features that now read dark stop being D7 subjects (existing rule).
- **Commitments:** silent raises use a new key, so they never collide with `maturation:<id>`; at most five raises per pass overall, unchanged.
- **PR 4044** (dated owners on dark rungs) edits the same files; whichever merges second adapts.
- **Coverage ratchet and dark-gate lint:** unchanged; the new rows only add known paths.

## 6. External surfaces

- `GET /maturation/ladder`: new optional fields `silent`, `stale` and three counts (additive). `/maturation/board` ladder facts gain `silent`.
- A new state file `.instar/state/maturation-ladder-state.json` per machine (registered).
- New optional setting `maturation.ladder.silentTopic`.
- Commitments raised in the review topic (or silent topic): records with the beacon off, no messages.
- Rung readings change for the audited entries on every agent: eight-plus read dark on development agents where the code treats unset as off; entries declared `on` with no shipped key (for example `threadline.requiredAck`, `recommendedServices.email`, `monitoring.crashLoopPauser`) now read `fleet` (or `dry-run` where practice is the default), which is what the code does.
- Operator surface: no new operator action; the ladder is read by the review job and agents. No operator surface — not applicable.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — the change adds fields to a JSON route and its board facts; no dashboard file is touched.

## 7. Multi-machine posture (Cross-Machine Coherence)

Proxied on read, as the parent ladder spec declares: each machine derives its ladder from the shipped registry, its config and its logs, and `/maturation/board?scope=pool` merges every machine's ladder facts, now including `silent`. Raises stay on the lease holder, for features silent there; the ask names the machine. The state file is per machine like the audit and evidence logs it summarises, registered as `machine-local`. No user-facing notices (records only). No URLs. Status surfaces: none of `/status`, `/health`, `/capabilities`, `/channels` change.

## 8. Rollback cost

Pure code and data revert. Unset switches read through the dev gate again; silent fields, counts and raises disappear (raises already open stay for the review to close); `stuck-blind` reads D7 again; the twelve rows, scanner and lint go. The state file left behind is ignored by the older build. After a revert, the older build sees the audited entries move back to `dev-agent-live`, arms its harm watch and reads them `harmed` after 3 days; the review closes those with the revert as reason.

---

## Conclusion

Converged spec, implementation matches it with two noted deviations: (1) the lint reads the staged `ConfigDefaults.ts` and `devGatedFeatures.ts` by parsing them with the TypeScript compiler API (`literalKeyPaths`, `devGatedPaths`) rather than loading them with `tsx`, which is not installed in this repository; the effect is the same staged-version reading, and the ratchet-owned exemption is approximated as "dev-gated, or a key `ConfigDefaults` sets" rather than the full `maturationUniverse()` (guard-manifest and exclusion paths are not exempted, so the lint is at most stricter there). (2) The spec's audit ("about 48") came to 90 plain switches outside the dev-gated registry proper (57, then 33 in `DARK_GATE_EXCLUSIONS` found by the second pass); all are declared, with their read sites in the tables below.

---

## Second-pass review (if required)

**Reviewer:** independent second-pass reviewer (fresh Claude subagent, opus), given the code and spec, not this artifact's conclusions. It probed the modules with plain node and a stand-in test runner.
**Independent read of the artifact: concur** (after its first read raised concerns, all resolved; the reviewer re-checked the fixed tree, write-tree dd7618a6, and concurred). Findings and what was done:
- Two new tests were wrong as written (the `on` reading against an explicit live false, which correctly reads `fleet`; a scanner test binding whose name contained DEFAULT). Fixed.
- The registry test counted `DARK_GATE_EXCLUSIONS` as dev-gated, so 33 more plain switches (for example `routingSpend.money`) kept the false dev-gated reading. The test now uses `DEV_GATED_FEATURES` only, and those 33 were audited and declared (30 off, 2 dev-gated, 1 on).
- A machine becoming a development agent moved gated switches with unchanged raw values, so it armed no harm watch. `developmentAgent` is now part of the raw values for gated reads; tested.
- A silent rare feature was relabelled `stuck-blind`; it keeps `stuck-rare`; tested.
- Nits taken: one unreadable pass keeps the silence clock; `flagMissing` is false for `unset: on`; a `ladder:` comment is checked only on candidate reads; an exact-path match counts only at the end of a chain. Nits left: `CONFIG_PROPERTY_ROOTS` trusts `this.config` / `options.config` in any class (the first-segment rule limits false blocks, and the November backtest measured the effect); `default-object` reads only ever advise.
- The `Change class:` line was judged right.

---

## Evidence pointers

- November backtest (every first-parent commit on main, 2026-11-01 to 2026-12-01, judged with today's registry): 1,734 commits; the check would have blocked 12 reads in 10 commits and advised on 313 reads in 141 commits (opt-in 272, dev-gate 26, practice 13, DEFAULT object 2). Of the blocks, about 9 are true catches of features that still have no ladder row today (`subscriptionPool.routineCodexPlacement`, `recommendedServices.offers`, `recommendedServices.reoffers`, `mobilePairing.trustApproval`, `multiMachine.conversationGraph.storage`, `routingSpend`, `multiMachine.coherenceJournal.replication` twice), and 3 are false positives on the machine-pairing master switch `multiMachine.enabled`, which is infrastructure rather than a feature default (an author would add a `ladder-exempt` line). No form had more false positives than catches, so none was narrowed. The true catches go to Gap Fixes for triage with the PR.
- Registry drift test: no traced read contradicts a declared `unset` across `src/`; 19 untraceable reads pinned.
- The nineteen cited read sites block (14) or advise (5) when unaccounted and pass when accounted.

### Audited `unset` per entry (57 plain switches outside the dev-gated registry)

| Entry | unset | First read site | Expression |
|---|---|---|---|
| needsYou.ownerAdmission | off | src/server/routes.ts:3598 | `ctx.config.needsYou?.ownerAdmission?.enabled === true ? gatedNeedsProvider : undefined` |
| multiMachine.messageSessionGeneration | off | src/commands/server.ts:22542 | `liveConfig.get<boolean>('multiMachine.messageSessionGeneration.enabled', false) === true` |
| contextBudget.deltaHook | off | src/server/AgentServer.ts:7930 | `options.liveConfig?.get?.<boolean>('contextBudget.deltaHook.enabled', false) === true` |
| contextBudget.sentinel | off | src/commands/server.ts:14687 | `liveConfig.get<boolean>('contextBudget.sentinel.enabled', false) === true` |
| contextBudget.backfill | off | src/commands/server.ts:20444 | `backfillEnabled: () => liveConfig.get<boolean>('contextBudget.backfill.enabled', false) ==` |
| recommendedServices.email | on | src/email/wireEmail.ts:94 | `enabled: () => input.config()?.enabled !== false` |
| apprenticeship.stallCoverageGate | on | src/core/ApprenticeshipStallGate.ts:140 | `if (raw === undefined \|\| raw === null) return { ...STALL_GATE_DEFAULT } // {enabled:true` |
| commitments.autoExpiry | on | src/monitoring/CommitmentTracker.ts:2452 | `enabled: this.config.autoExpiry?.enabled ?? true` |
| evolutionActions.autoExpiry | off | src/core/EvolutionManager.ts:296 | `if (config.autoExpiry?.enabled === true) { /* start sweep timer */ }` |
| mobilePairing.native.attachmentBrowse | off | src/server/mobileAttachmentBrowseRoutes.ts:40 | `config.mobilePairing?.native?.attachmentBrowse?.enabled === true` |
| models.tierEscalation | off | src/core/ModelTierEscalation.ts:429 | `enabled: typeof r.enabled === 'boolean' ? r.enabled : d.enabled  // d = DEFAULT_TIER_ESCAL` |
| monitoring.bootHealthBeacon | on | src/commands/server.ts:5585 | `if (config.monitoring?.bootHealthBeacon?.enabled !== false)` |
| monitoring.codexArmSessionSweeper | on | src/monitoring/CodexArmSessionSweeper.ts:350 | `this.cfg = mergeDefaults(DEFAULT_CODEX_ARM_SESSION_SWEEPER_CONFIG /* enabled:true, dryRun:` |
| monitoring.contextWedgeSentinel.autoRecovery | off | src/commands/server.ts:17738 | `const autoRecovery = wedgeCfg.autoRecovery ?? { enabled: false, dryRun: true }` |
| monitoring.crashLoopPauser | on | src/commands/server.ts:10014 | `if (clpCfg.enabled !== false) {` |
| monitoring.enforcedTermination | dev-gated | src/commands/server.ts:14035 | `if (resolveDevAgentGate(etCfgRaw.enabled, config)) {` |
| monitoring.growthAnalyst.blockedDigestEscalation | dev-gated | src/server/AgentServer.ts:6207 | `blockedDigestEscalationEnabled: () => resolveDevAgentGate(options.config.monitoring?.growt` |
| monitoring.growthAnalyst.darkFlagInventory | dev-gated | src/server/AgentServer.ts:6070 | `enabled: resolveDevAgentGate(options.config.monitoring?.growthAnalyst?.darkFlagInventory?.` |
| monitoring.processFootprintMonitor | dev-gated | src/server/AgentServer.ts:4546 | `if (resolveDevAgentGate(pfCfg?.enabled, options.config)) { new ProcessFootprintMonitor(...` |
| monitoring.promiseBeacon.escalation | dev-gated | src/commands/server.ts:20872 | `const escEnabled = resolveDevAgentGate(escRawCfg.enabled as boolean \| undefined, config);` |
| multiMachine.coherenceJournal.replication.compaction | off | src/commands/server.ts:6587 | `if (compactionConfig?.run === true) {` |
| multiMachine.leaseSelfHeal.churnDetector | dev-gated | src/core/MultiMachineCoordinator.ts:863 | `const enabled = resolveDevAgentGate(c?.enabled, this.config);` |
| multiMachine.nobodyPollingRecovery | dev-gated | src/core/MultiMachineCoordinator.ts:900 | `enabled: resolveDevAgentGate(m?.nobodyPollingRecovery?.enabled, this.config)` |
| multiMachine.pollFollowsLease | dev-gated | src/core/MultiMachineCoordinator.ts:881 | `return resolveDevAgentGate(m?.pollFollowsLease?.enabled, this.config);` |
| multiMachine.seamlessOrchestrator | dev-gated | src/commands/server.ts:21923 | `const soEnabled = resolveDevAgentGate(soCfg.enabled as boolean \| undefined, config);` |
| multiMachine.zombieRelinquish | dev-gated | src/core/MultiMachineCoordinator.ts:916 | `enabled: resolveDevAgentGate(m?.zombieRelinquish?.enabled, this.config)` |
| subscriptionPool.codexDeviceLimit | dev-gated | src/commands/server.ts:18829 | `enabled: resolveDevAgentGate(typeof raw?.enabled === 'boolean' ? raw.enabled : undefined, ` |
| subscriptionPool.proactiveSwap.antiThrash | on | src/core/SwapAntiThrash.ts:97 | `enabled: block?.enabled ?? true,` |
| threadline.requiredAck | on | src/threadline/requiredAckService.ts:49 | `return (liveEnabled ?? config.threadline?.requiredAck?.enabled) !== false;` |
| threadline.verifiedPairing | dev-gated | src/commands/server.ts:23763 | `enabled: resolveDevAgentGate(vp?.enabled, config)` |
| memoryPrivacy | off | src/users/wireMemoryPrivacy.ts:102 | `return { ...memoryConfig, enabled: memoryConfig.enabled === true };` |
| multiMachine.jobDefinitionSync | off | src/server/routes.ts:21879 | `const jobPortableSync = ctx.config.multiMachine?.jobDefinitionSync?.enabled && ... ? new J` |
| benchmarkDivergence | dev-gated | src/server/routes.ts:28852 | `resolveDevAgentGate(ctx.config.benchmarkDivergence?.enabled, ctx.config)` |
| feedbackFactory.receiverPersistence | off | src/server/AgentServer.ts:4988 | `if (rp?.enabled === true && options.config.stateDir && inboxOwner !== inboxSelfMachineId) ` |
| gitBackup | on | src/commands/server.ts:7168 | `const gitBackupEnabled = config.gitBackup?.enabled !== false;` |
| monitoring.reportExternalProcesses | on | src/commands/server.ts:17097 | `reportExternalProcesses: config.monitoring?.reportExternalProcesses !== false,` |
| monitoring.staleBackstop | on | src/commands/server.ts:27783 | `if (staleCfg.enabled !== false) {` |
| monitoring.skillLearning | off | src/monitoring/skillLearning/wire.ts:136 | `enabled: block.enabled === true,` |
| workBoard.asks | dev-gated | src/core/WorkCardStore.ts:48 | `return resolveDevAgentGate(config?.workBoard?.enabled, config);  // workBoardEnabled()` |
| workBoard.agentWorkCards | on | src/core/WorkBoardService.ts:79 | `enabled: rc.enabled !== false,` |
| contextBudget | on | src/commands/server.ts:14796 | `switchOn: () => liveConfig.get<boolean>('contextBudget.compactionRecovery.enabled', true) ` |
| projectApps.builtin | dev-gated | src/core/ProjectAppStore.ts:41 | `return resolveDevAgentGate(config?.projectApps?.enabled, config) && chiefOfStaffStoreEnabl` |
| projectApps.custom | dev-gated | src/server/ProjectAppSandbox.ts:20 | `return resolveDevAgentGate(config?.projectApps?.custom?.enabled, config ?? {});` |
| multiMachine.stateSync.conversationGraphSuggestions | on | src/commands/server.ts:6806 | `const _suggestionDecisionsOn = !!coherenceJournal && _stateSyncStoresBase?.conversationGra` |
| multiMachine.stateSync.telegramTopicNames | on | src/commands/server.ts:6809 | `_telegramTopicNamesOn = !!coherenceJournal && _stateSyncStoresBase?.telegramTopicNames?.en` |
| monitoring.localVerify.importRelatedRerun | off | src/localVerify/localVerifyWiring.ts:738 | `liveConfig.get<boolean>('monitoring.localVerify.importRelatedRerun', false) === true` |
| local-verify-likely-failing-first | stage on: "on" | src/localVerify/localVerifyWiring.ts:747 | `liveConfig.get<unknown>('monitoring.localVerify.likelyFailingFirst', 'off')` |
| local-verify-named-flake-retry | off | src/localVerify/localVerifyWiring.ts:740 | `liveConfig.get<boolean>('monitoring.localVerify.namedFlakeRetry', false) === true` |
| local-verify-queue-controls | off | src/localVerify/localVerifyWiring.ts:742 | `liveConfig.get<boolean>('monitoring.localVerify.queueControls', false) === true` |
| toneGate.siblingReach | dev-gated | src/server/routes.ts:4792 | `return resolveDevAgentGate(live ?? boot, ctx.config);  // siblingReachOn` |
| local-verify-borrowed-unit-slices | off | src/localVerify/helper/helperConfig.ts:74 | `if (r.enabled !== true) return null;` |
| local-verify-peer-works-through-restart | off | src/localVerify/localVerifyWiring.ts:744 | `liveConfig.get<unknown>('monitoring.localVerify.peerWorksThroughRestart.enabled', false)` |
| agentLinks | off | src/server/AgentServer.ts:2753 | `(liveConfig.get<unknown>('agentLinks.enabled', false) : config.agentLinks?.enabled) === tr` |
| projectMomentum | off | src/core/ProjectMomentumRecords.ts:701 | `return pm?.enabled === true;  // projectMomentumEnabled` |
| meetingTranscript | off (no reader yet) | (none) | `` |
| projectMomentum.purposeReview | off | src/core/PurposeReviewRecords.ts:282 | `enabled: b.enabled === true,  // readPurposeReviewConfig` |
| monitoring.localVerify.selfHeal | dev-gated | src/localVerify/lineSteward/wiring.ts:101 | `return resolveDevAgentGate(lv.selfHeal?.enabled, config as never);  // lineStewardApplies` |

### Second audit (33 switches in `DARK_GATE_EXCLUSIONS`)

| Entry | unset | First read site | Expression |
|---|---|---|---|
| notifications.selectivity.digest | off | src/messaging/NotificationSelectivityGate.ts:272 | `const digestOn = this.config().digest?.enabled === true;` |
| autonomousSessions.codexTaskContinuation | off | src/core/CodexTaskContinuationStore.ts:132 | `this.cfg = mergeDefaults(DEFAULTS, config)  // DEFAULTS.enabled: false (line 70)` |
| cartographer.freshnessSweep | off | src/commands/server.ts:21804 | `if (paidFsCfg?.enabled && sharedLlmQueue)` |
| mentee | off | src/server/AgentServer.ts:9752 | `mergeDefaults(DEFAULT_MENTEE_CONFIG, config.mentee ?? {})  // DEFAULT_MENTEE_CONFIG.enable` |
| mentor | off | src/server/AgentServer.ts:9831 | `mergeDefaults(DEFAULT_MENTOR_CONFIG, config.mentor ?? {})  // DEFAULT_MENTOR_CONFIG.enable` |
| mentor.autonomousFix | off | src/scheduler/MentorOnboardingRunner.ts:274 | `const autonomous = cfg.autonomousFix?.enabled === true;` |
| monitoring.agentSleep | off | src/commands/server.ts:27679 | `enabled: _sleepCfg?.enabled ?? false,` |
| monitoring.agentWorktreeReaper | off | src/monitoring/AgentWorktreeReaper.ts:326 | `this.cfg = mergeDefaults(DEFAULT_AGENT_WORKTREE_REAPER_CONFIG, cfg ?? {})  // enabled: fal` |
| monitoring.diskSteward.prune | off | src/monitoring/diskSteward/wiring.ts:129 | `pruneEnabled: () => dsCfg().prune?.enabled === true,` |
| monitoring.apprenticeshipCycleSla | off | src/server/AgentServer.ts:6327 | `if (cfg?.enabled === true && this.apprenticeshipCycleStore) {` |
| monitoring.correctionLearning | off | src/core/correctionLearningMode.ts:13 | `const preferencesEnabled = config.monitoring?.correctionLearning?.enabled === true;` |
| monitoring.geminiCapacityEscalation | off | src/server/AgentServer.ts:6347 | `if (cfg?.enabled === true) {` |
| monitoring.greenPrAutoMerge | off | src/commands/server.ts:28009 | `if (gpCfg?.enabled) {` |
| monitoring.mcpProcessReaper | dev-gated | src/commands/server.ts:27541 | `return { ...(mcfg ?? {}), enabled: resolveDevAgentGate(mcfg?.enabled, config) };` |
| monitoring.resumeQueue | on | src/commands/server.ts:13404 | `if (rqCfg.enabled ?? true) {` |
| monitoring.sessionReaper | off | src/monitoring/SessionReaper.ts:657 | `this.cfg = mergeDefaults(DEFAULT_SESSION_REAPER_CONFIG, cfg ?? {})  // enabled: false (lin` |
| monitoring.windowRunLiveness.cadenceExecutor | off | src/server/AgentServer.ts:6918 | `options.windowRunCadenceExecutor ?? (windowRunLivenessAuthority && cadenceRaw?.enabled ===` |
| multiMachine.leaseSelfHeal.preferredCaptainHandback | off | src/commands/server.ts:7690 | `enabled: c.enabled === true,` |
| multiMachine.leaseSelfHeal.silentStandbyRelinquish | off | src/core/MultiMachineCoordinator.ts:1735 | `this.config.multiMachine?.leaseSelfHeal?.silentStandbyRelinquish?.enabled && ...` |
| multiMachine.leaseSelfHeal.soloCaptainHold | off | src/commands/server.ts:7542 | `return sch?.enabled ? { enabled: true } : null;` |
| multiMachine.leaseSelfHeal.staleHolderTakeover | off | src/commands/server.ts:7532 | `if (!sht?.enabled) return null;` |
| multiMachine.sessionPool | off | src/core/inboundQueueConfig.ts:114 | `return cfg?.enabled && cfg?.stage ? String(cfg.stage) : 'dark';  (resolveSessionPoolStage)` |
| multiMachine.sessionPool.holdForStability | off | src/commands/server.ts:34410 | `const hcfg = mergeDefaults(iqcMod.DEFAULT_HOLD_FOR_STABILITY_CONFIG, ...holdForStability) ` |
| multiMachine.sessionPool.inboundQueue | off | src/commands/server.ts:34409 | `const qcfg = mergeDefaults(iqcMod.DEFAULT_INBOUND_QUEUE_CONFIG, ...inboundQueue)  // enabl` |
| multiMachine.sessionPool.ownershipCheckedSpawn | off | src/commands/server.ts:7788 | `return { enabled: o.enabled === true, dryRun: o.dryRun !== false };` |
| multiMachine.stateSync.threadlinePairing | off | src/threadline/pairingReplicationWiring.ts:132 | `return ss?.threadlinePairing?.enabled === true;  (isThreadlinePairingReplicationEnabled, r` |
| multiMachine.stateSync.sessionTranscripts | dev-gated | src/commands/server.ts:6768 | `const _stateSyncStoresBase = resolveStateSyncStores(config)  // devAgentGate.ts:79 enabled` |
| prGate.classClosure | off | scripts/class-closure-lint.mjs:135 | `enabled: cc.enabled === true,` |
| remoteDesktop | off | src/server/AgentServer.ts:4610 | `if (options.config.remoteDesktop?.enabled === true && (darwin\|\|linux) && ...)  // only p` |
| routingSpend.money | off | src/server/routes.ts:20623 | `if (ctx.config.routingSpend?.money?.enabled === true) return true;  (moneyOn; else falls b` |
| routingSpend.geminiPaygLane | off | src/server/routes.ts:20623 | `if (ctx.config.routingSpend?.money?.enabled === true) return true;` |
| subscriptionPool.assistedRelogin | off | src/commands/server.ts:19321 | `if (reloginCfg?.enabled === true && subscriptionLoginLedger && ...)` |
| threadline.a2aCheckIn | off | src/commands/server.ts:23234 | `if (a2aCheckInCfg?.enabled && _sharedIntelligence && telegram) {` |

The eight confirmed by the 5 December inventory (off): contextBudget.deltaHook, contextBudget.backfill, mobilePairing.native.attachmentBrowse, multiMachine.jobDefinitionSync, local-verify-borrowed-unit-slices, agentLinks, projectMomentum, meetingTranscript (no reader). The twelve new rows' read sites are listed in the spec, section 2.3.

---

## Class-Closure Declaration (display-only mirror)

- **`defectClass`** — `unbounded-self-action` (the ladder raise controller gains a reason).
- **`closure`** — `guard`.
- **`guardEvidence`** — `{ enforcementType: ratchet, citation: tests/unit/self-action-convergence.test.ts (maturation-ladder-raise in src/testing/selfActionRegistry.ts), howCaught: the silent reason fires at most once per open commitment under maturation-silent:<id> and again only one freshness bound (at most 7 days) after its last raise, read back from the audit and the saved state across restarts, inside the unchanged five-per-pass cap on the lease holder only; the controller entry's bound text is updated and the convergence ratchet re-checks it }`.
