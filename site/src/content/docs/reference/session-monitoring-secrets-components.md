---
title: Session, Monitoring and Secrets Components Reference
description: Source responsibilities for the components that watch sessions, recover stalls, gate outbound messages, and store secrets.
---

This reference lists the source components that keep sessions healthy and observable, review what an agent sends, and hold its secrets. Each entry names what the component does, according to its own source header. It describes this checkout. It does not promise that an optional feature is enabled on a given agent. Source links identify the implementation to read before changing behaviour.

The coverage inventory calls PascalCase source files "classes." Some entries below are function modules instead.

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

### SendGateway

[SendGateway](https://github.com/JKHeadley/instar/blob/main/src/core/SendGateway.ts) is the central review point for outbound messages. A message passes four stages: credential and personal-data detection (fail-closed), heuristic quality checks, grounding of URLs and names against the canonical registry, and optional LLM reviewers. Every outbound channel calls it before sending.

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
