/**
 * Stage-B certified-set manifest (spec: stage-b-evidence-code-binding).
 * Maintained ONLY by scripts/stage-b-certified-fingerprint.mjs --write, which
 * refuses to rebind old evidence onto changed code. Every closure member is
 * either certified (fingerprinted) or excluded with a written reason; the
 * --check partition is fail-closed for anything new.
 */
export const STAGE_B_CERTIFIED_SET = {
  "roots": [
    "src/core/InboundDeliveryStore.ts",
    "src/core/CodexDeliveryObserver.ts",
    "src/core/CodexComposerAdapter.ts",
    "src/core/CodexLifecycleProductionComposition.ts",
    "src/core/StageBStartupReadiness.ts"
  ],
  "certified": [
    "src/core/CodexComposerAdapter.ts",
    "src/core/CodexDeliveryObserver.ts",
    "src/core/CodexLifecycleProductionComposition.ts",
    "src/core/InboundDeliveryStore.ts",
    "src/core/SessionRecoveryChannel.ts",
    "src/core/SessionRecoveryConsumer.ts",
    "src/core/StageBStartupReadiness.ts"
  ],
  "excluded": [
    {
      "file": "src/core/ThrowawayAgentGuard.ts",
      "reason": "Test-agent leak guard (temp-folder / expiring / test-deploy classification, auto-start and job refusals, expiry teardown and startup decision, all run from the server, not from the certified files), now reached through Config only to decide whether a throwaway forwards feedback; it decides nothing about inbound delivery, recovery or session lifecycle and is not code the Stage-B canary exercises; certified by tests/unit/ThrowawayAgentGuard.test.ts and tests/unit/Config-throwaway-scheduler.test.ts."
    },
    {
      "file": "src/core/verifierAdvertShape.ts",
      "reason": "Pure shape of the lead's signed verifier block on the machine-coherence advert (field list, alphabets, byte cap, canonical payload, receive clamp): no I/O, no signing, no Local Verify imports; reached through machineCoherenceAdvert; a dropped block only yields components-unavailable on the Line Steward, outside the Stage-B canaried delivery path, certified by tests/unit/line-steward-verifier-advert.test.ts."
    },
    {
      "file": "src/core/importedHistoryPaths.ts",
      "reason": "Three string constants naming the imported-history folder (no I/O, no state, no delivery logic), reached through FileClassifier and the gitignore lists; outside the Stage-B canaried delivery path."
    },
    {
      "file": "src/core/boundedInput.ts",
      "reason": "Pure string helpers (boundedHead/boundedTail) with no imports, I/O or state; reached through the excluded MessagingToneGate to bound prompt context, outside the Stage-B canaried delivery path, certified by tests/unit/bounded-judgment-input.test.ts."
    },
    {
      "file": "src/core/GraphDurableFileMemo.ts",
      "reason": "Process-local memo of files already flushed, reached through SecretStore. It only skips a repeat fsync of unchanged content and holds no inbound-delivery or lifecycle logic."
    },
    {
      "file": "src/lifeline/pollDecision.ts",
      "reason": "Pure reading of the polling settings, reached through takeoverReadiness, whose report shape the shared types name. No imports, no I/O and no state; it has no part in the certified delivery path."
    },
    {
      "file": "src/core/takeoverReadiness.ts",
      "reason": "Whether a machine may lead and could answer, as each machine reports it in its heartbeat. The shared types name only its report shape, erased at runtime; no I/O and no state, and it has no part in the certified Codex Stage-B delivery path."
    },
    {
      "file": "src/core/GraphMembershipTypes.ts",
      "reason": "Type-only graph membership shapes named by shared config types. Erased at runtime with no imports."
    },
    {
      "file": "src/core/quotedReply.ts",
      "reason": "The stored address of an answered message, its check, and the one line a session reads about it. Pure functions with no imports, I/O or state; reached through the excluded AppRecordSignatures, outside the Stage-B canaried delivery path, covered by tests/unit/app-dispatch-engine.test.ts."
    },
    {
      "file": "src/core/exactStopWords.ts",
      "reason": "The list of whole messages that stop a session and the exact comparison with it. No imports, I/O or state; reached through the excluded AppRecordSignatures, which judges the signed path of a stop with it. Outside the Stage-B canaried delivery path; covered by tests/unit/MessageSentinel-operator-channel-sacred.test.ts."
    },
    {
      "file": "src/core/AppRecordSignatures.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/machineSignatureVerify.ts",
      "reason": "The single machine-signature check, moved out of AppRecordSignatures and re-exported from it, so it is reached the same way: through team access on the mobile pairing service (team-roles-and-access step 2a). It imports only node:crypto and runs when a signed record is checked, not code the Stage-B canary exercises; certified by tests/unit/machine-signature-verify.test.ts."
    },
    {
      "file": "src/core/IdentityStore.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/heldMachines.ts",
      "reason": "Reached through IdentityStore, excluded here: in-memory registry operations with no file I/O or independent state; they say which machines wait for the owner after another was removed. No inbound-delivery or lifecycle logic, not code the Stage-B canary exercises; covered by tests/unit/held-machines.test.ts."
    },
    {
      "file": "src/core/IdentityFence.ts",
      "reason": "Reached through IdentityStore and AppRecordSignatures, both excluded here, by way of team access on the mobile pairing service. It keeps the order of machine identity updates and is not code the Stage-B canary exercises; covered by tests/unit/IdentityStore.test.ts."
    },
    {
      "file": "src/core/shadowSwapLock.ts",
      "reason": "Reached through IdentityStore, excluded here, which uses its general file lock (acquireFileLock) for machine identity updates. No inbound-delivery or lifecycle logic, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/boundedRead.ts",
      "reason": "Reached through shadowSwapLock, excluded here: size-limited file reads with node:fs only. No inbound-delivery or lifecycle logic, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/MachineIdentity.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/MobileDeviceKeys.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/friendlyMachineName.ts",
      "reason": "Reached through MachineIdentity (nickname assignment). It reads this computer's own name for the machine nickname; identity metadata only, no inbound-delivery or lifecycle logic, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/NicknameAssigner.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/TeamAccessEvents.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/TeamAccessMerge.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2b). Pure rules for how machines agree on access, run only when a team exists, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/TeamAccessLog.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/appConversationText.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/appMediaTypes.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/keyMaterialPaths.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/pairingWords.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/messaging/inboundCredentialMask.ts",
      "reason": "SEC-164 inbound key mask: pure text helpers over the excluded outbound credential guard (no I/O, no state, no delivery decision); it only replaces a live key with a fixed marker and never holds or drops a message, outside the Stage-B canaried delivery path, certified by tests/unit/sec164-inbound-mask.test.ts."
    },
    {
      "file": "src/messaging/outbound-credential-guard.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/permissions/TeamAccess.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/users/TeamConfinement.ts",
      "reason": "Reached through team access on the mobile pairing service (team-roles-and-access step 2a). It is identity, phone or access-record code that runs only when a phone connects, not code the Stage-B canary exercises."
    },
    {
      "file": "src/core/pipeErrorGuard.ts",
      "reason": "Stream error listener reached through the excluded ClaudeCliIntelligenceProvider; it only stops a closed pipe becoming an uncaught exception, and has no part in the certified Codex Stage-B delivery path."
    },
    {
      "file": "src/core/internalCallLogin.ts",
      "reason": "Claude-only login choice and readback for the fold's three claude children (docs/specs/internal-call-pool-login.md), reached through the excluded ClaudeCliIntelligenceProvider; a Codex launch never reads it, so it cannot change the behaviour the Stage-B evidence certifies; certified by tests/unit/internalCallLogin.test.ts and tests/e2e/fold-calls-pool-login-alive.test.ts."
    },
    {
      "file": "src/core/claudeChildAuth.ts",
      "reason": "Claude-only helper that passes the sign-in key to claude children; a Codex launch never reads it, so it cannot change the behaviour the Stage-B evidence certifies."
    },
    {
      "file": "src/core/credentialEnvNames.ts",
      "reason": "Names of credential environment variables; delivery code reaches it only through claudeChildAuth.ts, which a Codex launch never reads, so it cannot change the behaviour the Stage-B evidence certifies."
    },
    {
      "file": "src/monitoring/healthChoices.ts",
      "reason": "The person's hide and ignore choices on a health problem, reached through DegradationReporter; it decides only whether a degradation is recorded or shown, and has no part in the certified Codex Stage-B delivery path."
    },
    {
      "file": "src/monitoring/scrubSecrets.ts",
      "reason": "Text scrubber reached through healthChoices for a saved problem title; pure, and no part of the certified Codex Stage-B delivery path."
    },
    {
      "file": "src/monitoring/FeatureEvidenceLog.ts",
      "reason": "Write-only evidence log reached through DegradationReporter; its calls never throw, return nothing the caller reads, and do not alter the certified Codex Stage-B delivery path."
    },
    {
      "file": "src/utils/jsonl-rotation.ts",
      "reason": "Size-based log rotation used only by the evidence log in this closure; it never throws and does not alter the certified Codex Stage-B delivery path."
    },
    {
      "file": "src/permissions/SlackPrincipalResolver.ts",
      "reason": "Slack identity lookup reached only through memory privacy from the excluded SessionManager; no delivery logic, outside the Stage-B canaried path."
    },
    {
      "file": "src/permissions/types.ts",
      "reason": "Role type declarations reached through SlackPrincipalResolver; types and constants only, outside the Stage-B canaried path."
    },
    {
      "file": "src/users/MemoryAudience.ts",
      "reason": "Pure audience rules reached through the excluded SessionManager; no delivery logic, outside the Stage-B canaried path."
    },
    {
      "file": "src/users/MemoryPrivacy.ts",
      "reason": "Memory audience state reached through the excluded SessionManager; decides a session's memory folder, not message delivery, outside the Stage-B canaried path."
    },
    {
      "file": "src/scheduler/jobScriptProtocol.ts",
      "reason": "Shared deterministic script-job output parser reached through scheduler imports; it does not alter the certified Codex Stage-B delivery path and has separate script protocol unit and lifecycle coverage"
    },
    {
      "file": "src/core/machineLiveness.ts",
      "reason": "Display-only machine-evidence derivation (trustworthy-machine-load P1) reached through MachinePoolRegistry; it gates nothing in Stage-B canaried delivery and is certified by its own suites (tests/unit/machine-liveness*.test.ts, tests/integration/machine-liveness-pool.test.ts)"
    },
    {
      "file": "src/core/machineLoadReport.ts",
      "reason": "Reporting-only load sampler + verdict table (trustworthy-machine-load P1) reached through MachinePoolRegistry; it gates nothing in Stage-B canaried delivery and is certified by its own suites (tests/unit/machine-load-report.test.ts, tests/e2e/machine-load-report-lifecycle.test.ts)"
    },
    {
      "file": "src/monitoring/hostMemoryPressure.ts",
      "reason": "cross-cutting host-memory reader shared far beyond Codex delivery (reaper, revival, load report), certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/mergeDefaults.ts",
      "reason": "Pure shallow defaults-merge helper (no I/O, no state, no delivery logic) reached only through the excluded SessionLivenessOracle.ts; outside Stage-B canaried delivery behavior and covered by its own unit tests (tests/unit/core/mergeDefaults.test.ts)"
    },
    {
      "file": "src/core/AgentRegistryPaths.ts",
      "reason": "Shared agent registry path/test-isolation utility reached through excluded Config.ts; outside Stage-B canaried delivery behavior, with unchanged default registry location and separate registry-path tests"
    },
    {
      "file": "src/core/AccountFollowMeGrants.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/AccountFollowMeSpendSlice.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/AnthropicSubscriptionRouter.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/CircuitBreakingIntelligenceProvider.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/ClaudeCliIntelligenceProvider.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/CodexCliIntelligenceProvider.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/Config.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/CredentialAuditEmit.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/CredentialWriteFunnel.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/GateSignalDetectors.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/GeminiCliIntelligenceProvider.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/codexCapabilities.ts",
      "reason": "Codex CLI version and flag probes, reached through the excluded CodexCliIntelligenceProvider since 2026-11-17 (it picks gpt-6-sol / gpt-6-astra on a CLI below 0.166.0). Model selection only; no inbound-delivery or lifecycle logic, outside the Stage-B canaried path."
    },
    {
      "file": "src/core/codexToolFreeProfile.ts",
      "reason": "The tool-free argv for Codex calls holding outside text (SEC-175), reached through the excluded CodexCliIntelligenceProvider since 2026-11-22. Launch flags only; no inbound-delivery or lifecycle logic, outside the Stage-B canaried path."
    },
    {
      "file": "src/core/BlockingIntervalLog.ts",
      "reason": "Signal-only freeze diagnosis (lease-git-off-event-loop) reached through InFlightSyncOpMarker and SafeGitExecutor; records timings and log lines only, no delivery or lifecycle logic, dev-gated, certified by tests/unit/blocking-interval-log.test.ts — binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/eventLoopSpans.ts",
      "reason": "Signal-only freeze timing reached through BlockingIntervalLog; adds up the durations of named steps for one log line, no delivery or lifecycle logic, covered by tests/unit/event-loop-freeze-attribution.test.ts."
    },
    {
      "file": "src/core/InFlightSyncOpMarker.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/InstrumentAssessment.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/InteractivePoolIntelligenceProvider.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/JargonDetector.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/JudgmentProvenanceLog.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/leaveNoRecord.ts",
      "reason": "One refusal for engines that cannot keep a call out of their own session files, reached through the excluded engine providers; it runs before a call is started and has no part in the certified Codex Stage-B delivery path."
    },
    {
      "file": "src/core/llmErrorClass.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/LlmCircuitBreaker.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/MessagingToneGate.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/ModelTierEscalation.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/OAuthRefresher.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/PhysicalEffectLock.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/PiCliIntelligenceProvider.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/ProjectRoundLock.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/safeErrorDetail.ts",
      "reason": "pure helper that turns a failed command into fixed, prompt-free values (error class, exit code, signal, tmux failure kind); reached through the Codex provider's error path, never part of Codex delivery observation, composer, ledger or recovery; certified by its own suite"
    },
    {
      "file": "src/core/SafeFsExecutor.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/SafeGitExecutor.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/SecretMigrator.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/macKeychainTarget.ts",
      "reason": "Resolves Mac keychain file locations for credential storage, including the excluded macKeychainWrite helper. It has no inbound delivery, composer or session lifecycle behavior."
    },
    {
      "file": "src/core/keychainRefusal.ts",
      "reason": "Remembers since when the macOS keychain refuses this process, reached only through the excluded SecretStore and OAuthRefresher. No I/O, no value or name, no inbound-delivery or lifecycle logic, outside the Stage-B canaried path."
    },
    {
      "file": "src/core/macKeychainWrite.ts",
      "reason": "macOS keychain write helper reached only through the excluded SecretStore and GlobalSecretStore. It passes the master key on private stdin; no inbound-delivery or lifecycle logic, outside the Stage-B canaried path."
    },
    {
      "file": "src/core/SecretStore.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/SessionLivenessOracle.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/SourceTreeGuard.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/SpawnCapIntelligenceProvider.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/SqliteRegistry.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/StageBActivationGate.ts",
      "reason": "release policy, not canaried delivery behavior; binding it would force irrelevant two-hour canaries for gate-policy fixes (incl. the code-binding fix itself), and it adds no adversarial protection since the manifest is equally PR-editable"
    },
    {
      "file": "src/core/canonicalFeedback.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/claudeForbiddenGuard.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/decisionQualityTypes.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/deferral-floor.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/devAgentGate.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/durableSecretScrub.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/dynamicMcpConfig.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/frameworkFacts.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/hostSemaphoreCore.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/hostSpawnSemaphore.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/inboundQueueConfig.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/intelligenceProviderFactory.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/specConstitutionCheckLedger.ts",
      "reason": "Constitution-check record store and the B25 rule text for the tone gate (one small JSON file, a peer-merge cache fed by an injected fetch, and a prompt renderer; no delivery logic); reached through MessagingToneGate, outside the Stage-B canaried delivery path, certified by its own suite"
    },
    {
      "file": "src/core/agent-reach.ts",
      "reason": "Pure reach-record builder/renderer for the tone gate's B17 context (no I/O beyond the injected registry read, no delivery logic); reached through MessagingToneGate, outside the Stage-B canaried delivery path, certified by its own suite"
    },
    {
      "file": "src/core/sibling-holdings.ts",
      "reason": "Memory-only cache of what the agent's other machines hold, feeding the tone gate's OTHER MACHINES context through agent-reach (injected fetch and roster, no delivery logic, no I/O of its own); reached through the excluded MessagingToneGate, outside the Stage-B canaried delivery path, certified by tests/unit/sibling-machine-reach.test.ts"
    },
    {
      "file": "src/core/internal-id-leak.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/machineCoherenceAdvert.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/machineCoherenceManifest.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/machineServesChannel.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/models.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/seamlessnessConfig.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/core/self-stop-floor.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/core/types.ts",
      "reason": "universal shared type module; changes routinely for every subsystem"
    },
    {
      "file": "src/data/codexStageBReleaseEvidence.ts",
      "reason": "the evidence itself; bound by artifactDigest, fingerprinting it would be circular"
    },
    {
      "file": "src/data/provenanceCoverage.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/data/stageBCertifiedSet.ts",
      "reason": "this manifest; self-reference would be circular"
    },
    {
      "file": "src/monitoring/CredentialProvider.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/monitoring/DegradationReporter.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/monitoring/ErrorCodeExtractor.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/monitoring/Redactor.ts",
      "reason": "cross-cutting utility shared far beyond Codex delivery, certified by its own suite; binding it would re-freeze releases on unrelated churn"
    },
    {
      "file": "src/providers/adapters/gemini-cli/models.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/adapters/gemini-cli/observability/geminiCapacityPolicy.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/adapters/gemini-cli/transport/geminiSpawn.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/adapters/openai-codex/errors.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/adapters/openai-codex/models.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/adapters/openai-codex/observability/eventNormalizer.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/adapters/openai-codex/transport/codexSpawn.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/adapters/openai-codex/transport/codexUsageParser.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/adapters/pi-cli/config.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/adapters/pi-cli/errors.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/adapters/pi-cli/policy.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/adapters/pi-cli/transport/oneShotCompletion.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/adapters/pi-cli/transport/piSpawn.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/capabilities.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/costAwareRouting.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/errors.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/events.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/primitives/observability/usageMeterProvider.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/primitives/transport/oneShotCompletion.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/registry.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/routing.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/providers/types.ts",
      "reason": "LLM-provider plumbing reached through a dynamic import in a certified module; shared across every internal LLM feature and certified by its own suites — binding it would re-freeze releases on unrelated provider churn"
    },
    {
      "file": "src/messaging/NotificationPreferences.ts",
      "reason": "Confirmed Telegram notification preference replication, reached through the notification gate; it cannot change Codex composer admission, inbound delivery observation, or recovery acknowledgment certified by Stage-B."
    },
    {
      "file": "src/messaging/fixedHealthAlerts.ts",
      "reason": "The fixed words of a few outbound health alerts, reached through the excluded DegradationReporter. Plain text and one pure comparison, no I/O and no state; it has no part in the certified Codex Stage-B delivery path."
    },
    {
      "file": "src/messaging/NotificationSelectivityGate.ts",
      "reason": "Outbound Telegram notification routing only, reached through excluded TelegramAdapter; it does not admit, observe, or acknowledge inbound Codex composer deliveries covered by the Stage-B canary."
    },
    {
      "file": "src/messaging/QuietNotificationStore.ts",
      "reason": "Local outbound Telegram quiet-feed persistence only, reached through the notification gate; it has no effect on the certified inbound Codex delivery state machine."
    },
    {
      "file": "src/messaging/ownReports.ts",
      "reason": "Decides only which quiet notices stand folded on the Notifications page, reached through the quiet-feed store; it compares texts and neither admits, observes nor acknowledges inbound Codex composer deliveries."
    },
    {
      "file": "src/messaging/notificationCategories.ts",
      "reason": "Closed outbound Telegram notification category declarations only, reached through the notification gate; no Codex composer or inbound delivery behavior."
    },
    {
      "file": "src/core/upgradeAnnouncement.ts",
      "reason": "Existing outbound release announcement front-matter parser, reached through notification category promotion; does not admit or observe inbound Codex composer deliveries certified by Stage-B."
    },
    {
      "file": "src/core/storageMachineName.ts",
      "reason": "Read-only machine nickname lookup and diagnostic error formatting reached through existing storage notices. It changes no Stage-B dispatch, receipt, delivery, admission or recovery decisions; it is outside the certified protocol canary surface."
    },
    {
      "file": "src/messaging/shared/channelIdentity.ts",
      "reason": "Pure human-facing display-name validation used by storage diagnostic labels. It changes no Stage-B protocol state, receipt validation, dispatch or recovery decisions."
    },
    {
      "file": "src/core/routineCodexPlacement.ts",
      "reason": "Optional finite account selection for new routine Sol helpers and outbound source reviews, reached through the shared config type and excluded MessagingToneGate. It does not implement Stage-B inbound composer admission, delivery observation, receipt storage or recovery acknowledgment; covered separately by routine placement HTTP and real-child lifecycle tests."
    },
    {
      "file": "src/core/windowAwareChoice.ts",
      "reason": "Pure quota-window validity and account-ranking functions reached through routine helper placement and the shared config type. They govern where new work runs, not Stage-B inbound composer admission, delivery observation or recovery acknowledgment; covered separately by window-aware choice and routine Codex placement tests."
    },
    {
      "file": "src/core/SubscriptionPool.ts",
      "reason": "Account roster, local credential-home eligibility and quota state reached through the routine-placement config dependency. This is the new-work account and metadata path, not the Stage-B inbound-delivery implementation; pool and placement behavior have separate tests."
    },
    {
      "file": "src/core/SubscriptionPoolAuthority.ts",
      "reason": "Bounded account-pool snapshot validation and persistence, reached through SubscriptionPool on the excluded routine-placement/config path. It does not implement the inbound message store, composer observer or recovery acknowledgment certified by Stage-B."
    },
    {
      "file": "src/core/CredentialLocationGate.ts",
      "reason": "Current account-to-login-slot lookup reached through the excluded account-pool metadata path. It supplies a new-work credential home, not Stage-B inbound delivery admission, observation or receipt state; credential placement is tested separately."
    },
    {
      "file": "src/core/CredentialLocationLedger.ts",
      "reason": "Credential-location custody state reached through the excluded account pool and its slot gate. Its subject is which local login home serves an account, not the Stage-B composer, inbound delivery ledger or recovery acknowledgment."
    },
    {
      "file": "src/core/InUseAccountResolver.ts",
      "reason": "Read-only account identity and dashboard in-use reporting reached through the excluded SubscriptionPool path. It does not select or deliver inbound Codex messages and is outside the Stage-B canaried delivery subject."
    },
    {
      "file": "src/core/SubscriptionAccountMetaReplicatedStore.ts",
      "reason": "Redacted subscription account metadata schema and replication helpers reached through the excluded account pool. It transports account metadata rather than conversations or Codex inbound delivery receipts; outside the Stage-B canaried subject."
    },
    {
      "file": "src/core/ReplicatedRecordEnvelope.ts",
      "reason": "Generic envelope validation and identity helpers reached through excluded subscription-account metadata replication. This new closure edge is account metadata, not Stage-B inbound delivery storage or acknowledgment; no certified delivery source imports changed."
    },
    {
      "file": "src/core/UnionReader.ts",
      "reason": "Pure replicated-record union and witness comparison reached through excluded subscription-account metadata. It folds account metadata on this dependency path, not Stage-B composer deliveries or recovery receipts."
    },
    {
      "file": "src/core/HybridLogicalClock.ts",
      "reason": "Generic hybrid-clock primitive reached through excluded account-metadata replication and union reading. No Stage-B certified delivery module changed or gained a direct clock dependency; this path is outside the canary subject."
    },
    {
      "file": "src/core/stableJson.ts",
      "reason": "Pure stable JSON representation helper reached through the excluded subscription-account metadata and authority path. It is not the Stage-B signed-artifact canonicalizer or inbound delivery implementation."
    },
    {
      "file": "src/core/subscriptionEnums.ts",
      "reason": "Subscription provider, framework and account-status enum definitions reached through the excluded account pool. Constants and type vocabulary only; no Stage-B composer, observation, receipt or recovery logic."
    }
  ],
  "fingerprint": "322c97356dfe54d7946b8667117866b8a792bc9d7cb30d4c4694a8ce5ab490ac",
  "artifactDigest": "5edb89654b5115b3af410a85f25acca0c89a7f2bda8541745ee05e33730ef493",
  "fileHashes": {
    "src/core/CodexComposerAdapter.ts": "8d4753c45f317092f3d1e8d6e5a73a875dbf046cbac20066220fa036b4f0e065",
    "src/core/CodexDeliveryObserver.ts": "a25c64dace6df4721b68c7bff90d432cf58d7594a01f2c4f038ce71599a23c4e",
    "src/core/CodexLifecycleProductionComposition.ts": "a94897fbd317af61c5ea8d09da7484b2799b985ef44af2e2cc304f769fff62a4",
    "src/core/InboundDeliveryStore.ts": "eb54da3eec8261505dc2c0f462c71bf747ebecb91c3bdee0668d4b0ca23ff497",
    "src/core/SessionRecoveryChannel.ts": "d38b8ebc6d073008ae2d9f9109a254019813499d5d327a3ff00e4b2a72272b65",
    "src/core/SessionRecoveryConsumer.ts": "6a00ca4993d188f1c95eaa7d156795804f00f7e10e600ea12fa2e8cd40423268",
    "src/core/StageBStartupReadiness.ts": "92275608368d44abc98802f9a445acc6419fd57bddb8c2e4935f32961d401183"
  },
  "boundAt": "2026-12-27",
  "boundBy": "echo (signed two-hour trial, approved by a non-author reviewer, 2026-12-26)",
  "note": "Fresh binding for the reader that steps over unknown record kinds and ends interrupted turns. The candidate that was tried is 597fea6e. In its trial of 2026-12-26 all 67 messages were delivered in 7,453,378 ms, with two server restarts, two interrupted turns and one move between two machines, and with every forbidden outcome at zero. The trial proves the way in, from the server to the conversation, and not the answers. Its signed evidence digest is bound here; the evidence of September 2026 stays withdrawn. The notes below are from the bindings before it. On 2026-10-27 the unrelated shared script protocol was classified as excluded; certified hashes and signed evidence are unchanged. On 2026-11-07, storageMachineName and channelIdentity were classified as diagnostic-only exclusions; certified hashes and signed evidence remain unchanged. On 2026-11-17, codexCapabilities (Codex CLI model probe, newly reached through the excluded Codex provider) was classified as an exclusion; certified hashes and signed evidence remain unchanged. On 2026-11-23, the routine Sol quota/account/config dependency closure (13 modules, reached through erased shared-type imports) was explicitly classified outside the Stage-B inbound-delivery subject under Chief directive 5ed1e0b9. The seven certified hashes, fingerprint and signed artifact remain unchanged; no fresh canary result is claimed."
} as const;

export type StageBCertifiedSet = typeof STAGE_B_CERTIFIED_SET;
