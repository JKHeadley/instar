---
title: Session, Monitoring and Secrets Components Reference
description: Source responsibilities for the components that watch sessions, recover stalls, gate outbound messages, and store secrets.
---

This reference lists the source components that keep sessions healthy and observable, review what an agent sends, and hold its secrets. Each entry names what the component does, according to its own source header. It describes this checkout. It does not promise that an optional feature is enabled on a given agent. Source links identify the implementation to read before changing behaviour.

The coverage inventory calls PascalCase source files "classes." Some entries below are function modules instead.

## Investigating an interruption

Use the symptom to choose which component to inspect first. A quiet session, a closed connection and a session that was deliberately stopped leave different records.

| Symptom | Component and evidence |
| --- | --- |
| Work went quiet | [ActiveWorkSilenceSentinel](https://github.com/JKHeadley/instar/blob/main/src/monitoring/ActiveWorkSilenceSentinel.ts) looks for a long pause after a registered session was producing output. The session does not need a linked topic. |
| A session disappeared | [ReapLog](https://github.com/JKHeadley/instar/blob/main/src/monitoring/ReapLog.ts) records exits, cleanup decisions and skipped attempts. Check it before assuming the server closed a session. |
| Two machines show the same conversation | [DuplicateSessionReconciler](https://github.com/JKHeadley/instar/blob/main/src/monitoring/DuplicateSessionReconciler.ts) repairs the ownership record. A separate cleanup step decides whether to close a copy. |
| A topic stopped receiving messages | [StrandedTopicSentinel](https://github.com/JKHeadley/instar/blob/main/src/monitoring/StrandedTopicSentinel.ts) flags topics whose owner still appears online but cannot serve them. It leaves ownership in place. |
| A connection closed unexpectedly | [SocketDisconnectSentinel](https://github.com/JKHeadley/instar/blob/main/src/monitoring/SocketDisconnectSentinel.ts) checks tracked sessions for a disconnect message and limits the number of recovery attempts. |
| A session fails immediately on retry | [ContextWedgeSentinel](https://github.com/JKHeadley/instar/blob/main/src/monitoring/ContextWedgeSentinel.ts) looks for recurring transcript errors that require a fresh session. |
| The server stalls during startup | [BootSlowCallbackAttributor](https://github.com/JKHeadley/instar/blob/main/src/monitoring/BootSlowCallbackAttributor.ts) measures slow callbacks during startup to help locate work blocking the event loop. |
| A request never returned | [RouteStartRecord](https://github.com/JKHeadley/instar/blob/main/src/monitoring/RouteStartRecord.ts) records when a request starts and finishes. A watcher can read the record even while the server is stalled. |

## Reading activity and monitoring reports

| Question | Component and evidence |
| --- | --- |
| What counts as activity? | [AgentActivityState](https://github.com/JKHeadley/instar/blob/main/src/monitoring/AgentActivityState.ts) tracks inbound messages and session starts in memory. Routine health checks do not keep the agent awake. |
| Can the agent sleep? | [SleepController](https://github.com/JKHeadley/instar/blob/main/src/monitoring/SleepController.ts) evaluates idle time and upcoming work. Read its decision separately from any action that puts the server to sleep. |
| Why is an insight missing? | [DashboardInsightEngine](https://github.com/JKHeadley/instar/blob/main/src/monitoring/DashboardInsightEngine.ts) prepares summaries from dashboard data. Check `GET /insights/status` for model availability and cached pages before requesting `GET /insights/:page`. |
| How often did a completion check fail? | [CompletionClaimFailureLedger](https://github.com/JKHeadley/instar/blob/main/src/monitoring/CompletionClaimFailureLedger.ts) records failures by turn and summarizes them by day. Use `GET /completion-claim/failures` for recent failures and `GET /completion-claim/stats` for the local classification count. |
| Which change caused a development failure? | [FailureLedger](https://github.com/JKHeadley/instar/blob/main/src/monitoring/FailureLedger.ts) links failures to the work and tools that produced them. By default, reports with the same source, cause commit and category increment the occurrence count. |
| Does the server monitor repeated deferrals? | The server does not start [DeferralPatternSentinel](https://github.com/JKHeadley/instar/blob/main/src/monitoring/DeferralPatternSentinel.ts) yet. It can analyze past decisions when a caller supplies them, but it does not appear in the live `/guards` list. |
| Has a backup stopped arriving? | [OnlineBackupWatch](https://github.com/JKHeadley/instar/blob/main/src/monitoring/OnlineBackupWatch.ts) checks whether a backup arrived, reports when it becomes overdue and reports recovery when backups resume. |
| Was a backup ever set up? | [NoOnlineBackupReminder](https://github.com/JKHeadley/instar/blob/main/src/monitoring/NoOnlineBackupReminder.ts) handles the separate case where the agent has no online backup. It sends a weekly reminder until a backup exists or the owner declines. |

## Investigating usage and job costs

| Question | Component and evidence |
| --- | --- |
| What did individual calls consume? | [UsageLedger](https://github.com/JKHeadley/instar/blob/main/src/monitoring/UsageLedger.ts) records token usage by call in SQLite and provides totals for reporting. |
| How did the available quota change? | [QuotaHistoryLedger](https://github.com/JKHeadley/instar/blob/main/src/monitoring/QuotaHistoryLedger.ts) retains a bounded history of quota readings. It provides historical observations without choosing an account. |
| Why has Gemini been unavailable for so long? | [GeminiCapacityEscalationMonitor](https://github.com/JKHeadley/instar/blob/main/src/monitoring/GeminiCapacityEscalationMonitor.ts) flags prolonged capacity blocks. Inspect `GET /gemini/capacity` for the monitor’s status. |
| How much work did a scheduled job use? | [JobCostReport](https://github.com/JKHeadley/instar/blob/main/src/scheduler/JobCostReport.ts) combines records by job slug and can freeze a baseline for later comparisons. |
| Why did a job skip a new investigation after restart? | [JobTriageStateStore](https://github.com/JKHeadley/instar/blob/main/src/scheduler/JobTriageStateStore.ts) preserves cooldowns, daily session counts and episode records on the machine that runs the job. |

## When a job misses a run

Start with the schedule and its machine. If the job ran, follow the result through triage, notification and review.

| Question | Where to look |
| --- | --- |
| Did the new scheduler inherit the job? | [JobCoverageMonitor](https://github.com/JKHeadley/instar/blob/main/src/core/JobCoverageMonitor.ts) compares the jobs seen on other machines with the local catalog when a machine takes over. |
| Did the job files arrive? | [JobPortableSync](https://github.com/JKHeadley/instar/blob/main/src/core/JobPortableSync.ts) transfers approved job files directly to the intended machine. A catalog entry alone does not prove that the files arrived. |
| Was a missed run requested twice? | [PromotionCatchUpStore](https://github.com/JKHeadley/instar/blob/main/src/scheduler/PromotionCatchUpStore.ts) records the automatic catch-up request for a verified local takeover so it can be made at most once. |
| Did the result need investigation? | [JobResultTriage](https://github.com/JKHeadley/instar/blob/main/src/scheduler/JobResultTriage.ts) assesses whether a script result warrants opening a session to investigate. |
| Is the same problem recurring? | [JobAnomalyEpisodeStore](https://github.com/JKHeadley/instar/blob/main/src/scheduler/JobAnomalyEpisodeStore.ts) keeps the local history of episodes observed by a script job. |
| Where did the explanation come from? | [JobAnomalyNarrator](https://github.com/JKHeadley/instar/blob/main/src/scheduler/JobAnomalyNarrator.ts) uses a bounded model call to explain an anomaly for a notification. |
| Did the job report the problem? | [JobAnomalyPusher](https://github.com/JKHeadley/instar/blob/main/src/scheduler/JobAnomalyPusher.ts) observes completed script runs for jobs that declare anomaly checks and prepares their status and notification. |
| Would the check catch a broken result? | [ScriptCanaryRunner](https://github.com/JKHeadley/instar/blob/main/src/scheduler/ScriptCanaryRunner.ts) runs examples designed to fail so a check that silently accepts everything can be detected. |
| Who reviews patterns across jobs? | [ScriptJobSupervisor](https://github.com/JKHeadley/instar/blob/main/src/scheduler/ScriptJobSupervisor.ts) reviews script jobs together in a daily model call. |
| What changed after switching to a script? | [ScriptRolloutReport](https://github.com/JKHeadley/instar/blob/main/src/scheduler/ScriptRolloutReport.ts) prepares a one-time report for each converted job on each machine after seven days. |
| Why does background work run less often? | [IdleAwareCadence](https://github.com/JKHeadley/instar/blob/main/src/monitoring/IdleAwareCadence.ts) schedules a longer interval when the agent is idle and a shorter one during activity. |

## When a message or attachment seems missing

A conversation can be present even when its files have not reached this machine. Check the local copy before investigating delivery.

| Question | Where to look |
| --- | --- |
| Where are the attachment bytes? | [AppMediaStore](https://github.com/JKHeadley/instar/blob/main/src/core/AppMediaStore.ts) stores the files locally by content hash, separately from the conversation journal. |
| How do other machines get the files? | [AppMediaReplicator](https://github.com/JKHeadley/instar/blob/main/src/core/AppMediaReplicator.ts) copies app media between machines belonging to the same agent. |
| Why did browsing resume at this message? | [AppAttachmentCursor](https://github.com/JKHeadley/instar/blob/main/src/core/AppAttachmentCursor.ts) encodes the position in the message index and checks the browsing scope when reading it back. |
| Which copy did the person open? | [AppAttachmentOpenToken](https://github.com/JKHeadley/instar/blob/main/src/core/AppAttachmentOpenToken.ts) binds an attachment selection to its viewing context and identifies the selected occurrence. |
| How does a conversation search find related wording? | [ConversationEmbeddingIndex](https://github.com/JKHeadley/instar/blob/main/src/memory/ConversationEmbeddingIndex.ts) indexes messages for searches by meaning. |
| Where is the summary updated? | [TopicSummaryTable](https://github.com/JKHeadley/instar/blob/main/src/memory/TopicSummaryTable.ts) owns writes to the topic summary table. The original conversation remains a separate record. |
| Why did a repeat reply disappear? | [OutboundContentDedup](https://github.com/JKHeadley/instar/blob/main/src/messaging/OutboundContentDedup.ts) checks for the same conversational reply sent again to the same topic. |
| Did delivery to another session fail? | [SenderNotifier](https://github.com/JKHeadley/instar/blob/main/src/messaging/SenderNotifier.ts) tells the sending session when a message to another session of the same agent reaches a terminal failure. |
| Why was a new alert topic not created? | [AttentionTopicGuard](https://github.com/JKHeadley/instar/blob/main/src/messaging/AttentionTopicGuard.ts) limits topic creation by source and across sources. It changes how an alert is delivered. |
| Are two observations part of one alert? | [AttentionConditionStore](https://github.com/JKHeadley/instar/blob/main/src/core/AttentionConditionStore.ts) gives a continuing condition a durable episode number. |
| Where are alerts without Telegram? | [LocalAttentionItems](https://github.com/JKHeadley/instar/blob/main/src/core/LocalAttentionItems.ts) keeps a local list for agents without a Telegram adapter. |
| What did an emergency stop do? | [EmergencyStopOutcomeStore](https://github.com/JKHeadley/instar/blob/main/src/messaging/EmergencyStopOutcomeStore.ts) records the reservation for a stop and its final outcome, including whether queue handling was confirmed. |

## When a conversation changes machines

| Question | Where to look |
| --- | --- |
| Did the machine lose its serving role? | [LeaseLapseRecorder](https://github.com/JKHeadley/instar/blob/main/src/core/LeaseLapseRecorder.ts) records lapses in the serving lease. The record itself does not trigger a restart. |
| Why did existing work move away? | [OverloadShedPlanner](https://github.com/JKHeadley/instar/blob/main/src/core/OverloadShedPlanner.ts) considers moving conversations after sustained overload. Admission rules separately govern new work. |
| Which machine ordered a session closed? | [RemoteCloseAudit](https://github.com/JKHeadley/instar/blob/main/src/core/RemoteCloseAudit.ts) keeps the relaying machine’s record of the close request. Check the receiving machine for the outcome. |
| Which login is in use here? | [InUseAccountResolver](https://github.com/JKHeadley/instar/blob/main/src/core/InUseAccountResolver.ts) identifies the subscription account in use for the Subscriptions dashboard. |
| What did the other machines consume? | [UsagePoolPuller](https://github.com/JKHeadley/instar/blob/main/src/monitoring/UsagePoolPuller.ts) collects usage totals from peers for the machine holding the serving lease. |
| Did someone request a rebalance? | [ManualQuotaBalance](https://github.com/JKHeadley/instar/blob/main/src/core/ManualQuotaBalance.ts) handles an explicit request to balance Codex usage. It does not schedule periodic moves. |
| What happens at a usage limit? | [UsageWallRescue](https://github.com/JKHeadley/instar/blob/main/src/core/UsageWallRescue.ts) checks whether a session can continue on a different account with available capacity. |
| Was the refusal a device limit? | [CodexDeviceLimitJudge](https://github.com/JKHeadley/instar/blob/main/src/core/CodexDeviceLimitJudge.ts) assesses the provider’s response for a device limit. |
| Why is one account unavailable here? | [CodexDeviceLimitTripwire](https://github.com/JKHeadley/instar/blob/main/src/core/CodexDeviceLimitTripwire.ts) tracks device-limit restrictions on this machine. |
| What happens to sessions already using it? | [DeviceLimitSessionMover](https://github.com/JKHeadley/instar/blob/main/src/core/DeviceLimitSessionMover.ts) handles moving interactive Codex sessions away from an account affected by that restriction. |
| Did two copies disagree? | [ConflictStore](https://github.com/JKHeadley/instar/blob/main/src/core/ConflictStore.ts) keeps unresolved replication conflicts and records how the operator resolves them. |
| Is there a backup away from this machine? | [BackupSecondCopy](https://github.com/JKHeadley/instar/blob/main/src/core/BackupSecondCopy.ts) handles the nightly copy of the newest backup to another computer belonging to the same agent. |

## When a sign-in appears stale

A working quota request and a working interactive login are separate observations. Check when each was verified.

| Question | Where to look |
| --- | --- |
| Which account was last verified? | [IdentityCheckLog](https://github.com/JKHeadley/instar/blob/main/src/monitoring/IdentityCheckLog.ts) records which login was confirmed in a configuration directory and when. |
| Is a new login check due? | [FreshProbeScheduler](https://github.com/JKHeadley/instar/blob/main/src/core/FreshProbeScheduler.ts) decides when to collect fresh evidence and which completed result is still current. |
| Did the session report a login problem? | [LoginLineJudge](https://github.com/JKHeadley/instar/blob/main/src/core/LoginLineJudge.ts) interprets the last short line of an idle Claude Code screen for signs of an expired login. |
| Can an interactive session recover? | [InteractiveLoginExpiredRecovery](https://github.com/JKHeadley/instar/blob/main/src/core/InteractiveLoginExpiredRecovery.ts) handles an expired interactive login even when the usage endpoint still responds. |
| Is the configured key working? | [ClaudeKeyHealth](https://github.com/JKHeadley/instar/blob/main/src/core/ClaudeKeyHealth.ts) monitors the configured Claude sign-in key and reports when it stops working. |
| Which executable launched the session? | [ClaudeBinaryRetainer](https://github.com/JKHeadley/instar/blob/main/src/core/ClaudeBinaryRetainer.ts) keeps a separate copy of the Claude executable for each retained version. |
| Did the sign-in finish after the code was entered? | [FollowMeCompletionWatcher](https://github.com/JKHeadley/instar/blob/main/src/core/FollowMeCompletionWatcher.ts) tracks the sign-in through its final outcome after the operator supplies the code. |
| Who acts on a revoked sharing permission? | [AccountFollowMeRevocation](https://github.com/JKHeadley/instar/blob/main/src/core/AccountFollowMeRevocation.ts) applies an existing revocation decision to account access on the receiving machine. |
| Which credential location should a reader use? | [CredentialLocationGate](https://github.com/JKHeadley/instar/blob/main/src/core/CredentialLocationGate.ts) resolves the current location for callers that support moving credentials. |
| Why was moving credentials disabled? | [CredentialEnvTokenGate](https://github.com/JKHeadley/instar/blob/main/src/core/CredentialEnvTokenGate.ts) detects when an environment token takes precedence over the credentials that would be moved. |
| How are competing changes ordered? | [CredentialWriteFunnel](https://github.com/JKHeadley/instar/blob/main/src/core/CredentialWriteFunnel.ts) serializes credential writes within the process. |
| Where are manual changes tracked? | [CredentialManualLevers](https://github.com/JKHeadley/instar/blob/main/src/core/CredentialManualLevers.ts) records use of the manual account controls. |

## When pairing or access changes

| Question | Where to look |
| --- | --- |
| Was the phone’s key activated? | [MobileDeviceKeyLedger](https://github.com/JKHeadley/instar/blob/main/src/core/MobileDeviceKeyLedger.ts) keeps the device key history, indexed by the hash of the public key. |
| Which host name did the phone use? | [MobileOwnNames](https://github.com/JKHeadley/instar/blob/main/src/core/MobileOwnNames.ts) tracks this computer’s names for signed requests from the mobile app. |
| How is the result of pairing followed up? | [PairingOutcomeWatches](https://github.com/JKHeadley/instar/blob/main/src/core/PairingOutcomeWatches.ts) keeps a durable watch for a pairing link issued with a topic. |
| Who can contact the agent? | [ReachablePeople](https://github.com/JKHeadley/instar/blob/main/src/users/ReachablePeople.ts) determines who can reach the agent independently of the memory privacy setting. |
| Which conversations need restricted access? | [TeamConfinement](https://github.com/JKHeadley/instar/blob/main/src/users/TeamConfinement.ts) identifies conversations that must run without the owner’s access. |
| How can the owner recover access? | [MemoryPrivacyRecovery](https://github.com/JKHeadley/instar/blob/main/src/users/MemoryPrivacyRecovery.ts) handles recovery when memory privacy prevents the usual conversation from opening. |
| Is a request still waiting for approval? | [AuthorizationRequestStore](https://github.com/JKHeadley/instar/blob/main/src/core/AuthorizationRequestStore.ts) keeps requests proposed by the agent for the operator to decide. |
| Why are PIN attempts delayed? | [PinThrottle](https://github.com/JKHeadley/instar/blob/main/src/core/PinThrottle.ts) limits repeated attempts in memory and handles owner alerts. |
| Which machine has permission to use a passkey? | [PasskeyGrantStore](https://github.com/JKHeadley/instar/blob/main/src/core/PasskeyGrantStore.ts) holds local grants for agent-held Google passkeys. |
| Which issuers are expected? | [PasskeyIssuerSet](https://github.com/JKHeadley/instar/blob/main/src/core/PasskeyIssuerSet.ts) holds the issuers the receiving machine expects for passkey mandates. |
| Has this mandate already been seen? | [PasskeyNonceLedger](https://github.com/JKHeadley/instar/blob/main/src/core/PasskeyNonceLedger.ts) keeps a durable record of mandate nonces received by this machine. |
| Has revocation reached the other machines? | [PasskeyRevokeOutbox](https://github.com/JKHeadley/instar/blob/main/src/core/PasskeyRevokeOutbox.ts) retries delivery of signed revocations to peers. |
| What changed in the agent’s identity? | [AgentIdentityAudit](https://github.com/JKHeadley/instar/blob/main/src/core/AgentIdentityAudit.ts) records identity events on this machine without storing key material. |

## Health and pressure

### HealthChecker

[HealthChecker](https://github.com/JKHeadley/instar/blob/main/src/monitoring/HealthChecker.ts) combines the health of several components into one status: tmux availability, session state, scheduler health and disk space.

### SystemReviewer

[SystemReviewer](https://github.com/JKHeadley/instar/blob/main/src/monitoring/SystemReviewer.ts) is the functional check behind `instar doctor`. Health checks say whether the engine is running; this runs lightweight probes that show whether features actually work end to end at runtime.

### MemoryPressureMonitor

[MemoryPressureMonitor](https://github.com/JKHeadley/instar/blob/main/src/monitoring/MemoryPressureMonitor.ts) detects system memory pressure, using `vm_stat` on macOS or `/proc/meminfo` on Linux. It moves through normal, warning and elevated levels, and restricts session spawning when pressure is elevated.

### NativeHealDegradationBridge

[NativeHealDegradationBridge](https://github.com/JKHeadley/instar/blob/main/src/monitoring/NativeHealDegradationBridge.ts) reports failed native-module repairs, such as a failed better-sqlite3 rebuild, through the user-visible degradation path. Without it, such a failure only reached a log file, and the agent ran with degraded memory features without an alert.

### ErrorCodeExtractor

[ErrorCodeExtractor](https://github.com/JKHeadley/instar/blob/main/src/monitoring/ErrorCodeExtractor.ts) extracts the error code of a degradation event and tags where it came from. Remediation runbooks may only match error codes from structured sources, never ones pulled out of free text.

### MissingLoginSessionDetector

[MissingLoginSessionDetector](https://github.com/JKHeadley/instar/blob/main/src/monitoring/MissingLoginSessionDetector.ts) is a signal-only guard. It reports a live session that is running on an account whose local login has gone missing, before that session dies silently.

## Sessions and stalls

### StallTriageNurse

[StallTriageNurse](https://github.com/JKHeadley/instar/blob/main/src/monitoring/StallTriageNurse.ts) recovers stalled sessions. When a message goes unanswered, it gathers context (terminal output, liveness, recent messages), asks an LLM for a diagnosis, and carries out a treatment: a nudge, an interrupt, an unstick or a restart.

### StuckInputSentinel

[StuckInputSentinel](https://github.com/JKHeadley/instar/blob/main/src/core/StuckInputSentinel.ts) periodically recovers messages left stuck at a tmux prompt. The in-process injection check runs on short timers that die with the server process. A message injected just before a crash could otherwise sit at the prompt forever.

### SessionMaintenanceRunner

[SessionMaintenanceRunner](https://github.com/JKHeadley/instar/blob/main/src/core/SessionMaintenanceRunner.ts) runs cheap housekeeping at every session boundary. It must finish within 15 seconds and must never make a session end fail.

### SessionMigrator

[SessionMigrator](https://github.com/JKHeadley/instar/blob/main/src/monitoring/SessionMigrator.ts) moves sessions off an account whose quota is near its reserve. It pauses the scheduler, picks the best other account, switches to it, and restarts the halted sessions.

### AccountSwitcher

[AccountSwitcher](https://github.com/JKHeadley/instar/blob/main/src/monitoring/AccountSwitcher.ts) changes the active Claude Code account through the credential provider, which supports the macOS Keychain and file-based stores. It accepts a partial account name.

### SubagentTracker

[SubagentTracker](https://github.com/JKHeadley/instar/blob/main/src/monitoring/SubagentTracker.ts) follows Claude Code subagents from start to stop: which ones are active, what each one produced, and each session's subagent history.

### HookEventReceiver

[HookEventReceiver](https://github.com/JKHeadley/instar/blob/main/src/monitoring/HookEventReceiver.ts) receives Claude Code hook events over HTTP. It stores them per session and emits typed events for other modules, such as the execution journal, to act on.

### InstructionsVerifier

[InstructionsVerifier](https://github.com/JKHeadley/instar/blob/main/src/monitoring/InstructionsVerifier.ts) tracks whether a session loaded its framework instruction file: CLAUDE.md for Claude Code, AGENTS.md for Codex. Without a framework hint, either file satisfies it, so a migration between frameworks does not raise a false alarm.

### ReflectionMetrics

[ReflectionMetrics](https://github.com/JKHeadley/instar/blob/main/src/monitoring/ReflectionMetrics.ts) counts tool calls, sessions and minutes since the last reflection and suggests one when a threshold is crossed. Collecting the counts costs no LLM calls, and the agent decides whether to reflect.

## Prompts and approvals

### PromptGate

[PromptGate](https://github.com/JKHeadley/instar/blob/main/src/monitoring/PromptGate.ts) watches session terminal output for interactive prompts: permission requests, clarifying questions and plan approvals. It hooks into the session monitor's tick rather than the dashboard connection, so it runs even with no dashboard open.

### InputClassifier

[InputClassifier](https://github.com/JKHeadley/instar/blob/main/src/monitoring/InputClassifier.ts) decides whether a detected prompt can be auto-approved or must go to the operator. Clear cases are settled by rules, and ambiguous ones by a small LLM.

## Outbound messages

### OutboundDedupGate

[OutboundDedupGate](https://github.com/JKHeadley/instar/blob/main/src/core/OutboundDedupGate.ts) catches an agent message that nearly repeats a recent message in the same conversation. This happens, for example, when a respawned session races a reply already in flight. It catches the repeat whatever caused it.

### ProxyCoordinator

[ProxyCoordinator](https://github.com/JKHeadley/instar/blob/main/src/monitoring/ProxyCoordinator.ts) is a per-topic lock shared by the presence proxy and the promise beacon. Only one of them posts in a topic at a time, so the user does not get two status notes within a second.

### CommitmentSentinel

[CommitmentSentinel](https://github.com/JKHeadley/instar/blob/main/src/monitoring/CommitmentSentinel.ts) scans conversation messages for commitments the agent made but did not register with the commitment tracker. It keeps a per-topic high-water mark, so each cycle reads only new messages.

## Token use

### LlmRateGate

[LlmRateGate](https://github.com/JKHeadley/instar/blob/main/src/monitoring/LlmRateGate.ts) applies throttles installed by the token-burn remediation runbook. LLM callers consult it before firing, and each throttle expires after its time limit. It enforces decisions made elsewhere and never decides on its own.

### AttributionResolver

[AttributionResolver](https://github.com/JKHeadley/instar/blob/main/src/monitoring/AttributionResolver.ts) is a pure function for burn detection. From a token-ledger event's session, working directory, prompt and model, it returns a key that groups calls of the same structural origin.

## Machines

### HeartbeatManager

[HeartbeatManager](https://github.com/JKHeadley/instar/blob/main/src/core/HeartbeatManager.ts) coordinates the awake and standby machines. The awake machine sends a heartbeat every two minutes, and standby machines watch it and fail over. It also detects split-brain and hardens failover with a cooldown and a limit on attempts.

## Updates and migrations

### UpdateChecker

[UpdateChecker](https://github.com/JKHeadley/instar/blob/main/src/core/UpdateChecker.ts) detects a new instar version on the npm registry, explains what changed, tells the user, and can apply the update. It then verifies and reports the result.

### MigratorStepEngine

[MigratorStepEngine](https://github.com/JKHeadley/instar/blob/main/src/core/MigratorStepEngine.ts) runs named, idempotent post-update migration steps once per version. A step that fails does not undo earlier steps or stop later ones.

### StopGateDb

[StopGateDb](https://github.com/JKHeadley/instar/blob/main/src/core/StopGateDb.ts) is the SQLite store for the gate that questions an unjustified stop. It records sessions, per-session continue counts, stuck state and daily per-agent totals.

## Secrets

### SecretManager

[SecretManager](https://github.com/JKHeadley/instar/blob/main/src/core/SecretManager.ts) is the single interface to every secret backend: Bitwarden (recommended), a local encrypted store, or manual entry. The chosen backend is saved under `~/.instar/secrets/`, so it survives reinstalling an agent.

### GlobalSecretStore

[GlobalSecretStore](https://github.com/JKHeadley/instar/blob/main/src/core/GlobalSecretStore.ts) is an encrypted secret store at `~/.instar/secrets/` that survives deleting and reinstalling an agent on the same machine. It uses AES-256-GCM. The master key is kept in the macOS Keychain, or derived from a password as a fallback.

### SecretMigrator

[SecretMigrator](https://github.com/JKHeadley/instar/blob/main/src/core/SecretMigrator.ts) moves secret fields out of the git-tracked `config.json` into the encrypted secret store, leaving placeholders behind. When the config is loaded, the two are merged back together transparently.
