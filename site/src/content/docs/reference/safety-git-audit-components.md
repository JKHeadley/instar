---
title: Safety, Git and Audit Components Reference
description: Source responsibilities for the components that guard destructive operations, keep audit records, and gate risky actions.
---

This reference lists the source components that stand between an agent and an irreversible action: the funnels for destructive git and file operations, the logs that record what happened, and the gates that hold a risky step. Each entry names what the component does, according to its own source header. It describes this checkout. It does not promise that an optional feature is enabled on a given agent. Source links identify the implementation to read before changing behaviour.

The coverage inventory calls PascalCase source files "classes." Some entries below are function modules instead.

## Destructive operation funnels

### SafeGitExecutor

[SafeGitExecutor](https://github.com/JKHeadley/instar/blob/main/src/core/SafeGitExecutor.ts) is the single funnel for destructive git invocations. Every destructive git call in the codebase routes through it, so the source-tree guard runs before the command. When auditing is enabled it also attempts to record the call; the audit write is fail-soft, so a write failure can leave the log incomplete. It exists because test fixtures once ran git directly and bypassed the guards in the manager constructors.

### SafeFsExecutor

[SafeFsExecutor](https://github.com/JKHeadley/instar/blob/main/src/core/SafeFsExecutor.ts) is the matching funnel for destructive filesystem calls (`rm`, `unlink`, `rmdir` and their sync and promise forms). Each wrapper resolves the real target path and refuses the instar source tree before touching disk. When auditing is enabled it attempts to record the operation through the same fail-soft writer as SafeGitExecutor, so a write failure can leave the log incomplete.

### SourceTreeGuard

[SourceTreeGuard](https://github.com/JKHeadley/instar/blob/main/src/core/SourceTreeGuard.ts) refuses destructive operations against the instar source tree and throws before any change is made. It is deliberately a brittle blocker. A false pass here would be catastrophic: an e2e fixture once committed over the real source checkout.

### GlobalInstallCleanup

[GlobalInstallCleanup](https://github.com/JKHeadley/instar/blob/main/src/core/GlobalInstallCleanup.ts) detects and removes global `instar` installations. Each agent manages its own version through its shadow install, and a stale global binary makes agents report the wrong version. It runs at server startup and after a successful auto-update.

## Audit and evidence records

### AuditTrail

[AuditTrail](https://github.com/JKHeadley/instar/blob/main/src/core/AuditTrail.ts) keeps a tamper-evident log of LLM merge operations: each LLM call, resolution decision, validation result, redaction event and security event. Each entry carries a hash of the previous one, so a changed entry breaks the chain.

### SecurityLog

[SecurityLog](https://github.com/JKHeadley/instar/blob/main/src/core/SecurityLog.ts) is an append-only security event log with hash-chain integrity. Each entry stores the SHA-256 hash of the previous entry, so retroactive tampering is detectable.

### CredentialAuditEmit

[CredentialAuditEmit](https://github.com/JKHeadley/instar/blob/main/src/core/CredentialAuditEmit.ts) is the single secret-scrub point for live credential re-pointing. Every credential-swap audit write, credential route response and attention item built by that feature passes through one `scrub` function. That keeps token material out of every stored or served record by construction, not by remembering to scrub at each call site.

### ApprovalLedger

[ApprovalLedger](https://github.com/JKHeadley/instar/blob/main/src/core/ApprovalLedger.ts) is the durable, signed, append-only record of operator approval decisions. It records each one as approved as-is, approved with a change, or rejected, with the reason for any difference. It computes per-class agreement ratios from those records.

### DecisionJournal

[DecisionJournal](https://github.com/JKHeadley/instar/blob/main/src/core/DecisionJournal.ts) records decisions that involve a significant trade-off, so they can be checked later against stated intent. It writes one JSON object per line to `decision-journal.jsonl` in the state directory and creates the file on the first entry.

### DispatchDecisionJournal

[DispatchDecisionJournal](https://github.com/JKHeadley/instar/blob/main/src/core/DispatchDecisionJournal.ts) adds dispatch-specific logging and queries on top of DecisionJournal. It uses the same file and marks its entries with `type: 'dispatch'`.

### ExecutionJournal

[ExecutionJournal](https://github.com/JKHeadley/instar/blob/main/src/core/ExecutionJournal.ts) records what actually happens, step by step, while a job runs, so patterns across runs can be found. It stores one JSONL file per job under the state directory's `execution-journal` folder, created on the first write.

### PendingInjectStore

[PendingInjectStore](https://github.com/JKHeadley/instar/blob/main/src/core/PendingInjectStore.ts) is the durable record of in-flight initial-message injects. It closes a gap where a server restart between a session's spawn and its first message silently dropped the user's message. The record is written at spawn and cleared after the inject runs.

## Redaction

### SecretRedactor

[SecretRedactor](https://github.com/JKHeadley/instar/blob/main/src/core/SecretRedactor.ts) removes secrets from content before an LLM sees it. It finds them two ways: patterns for known secret formats, and entropy scanning for unusual high-entropy strings. Replacements are indexed so the original values can be restored after the LLM's resolution.

### Redactor

[Redactor](https://github.com/JKHeadley/instar/blob/main/src/monitoring/Redactor.ts) is the redaction boundary for degradation events. It strips secrets, identifiers and absolute paths from text before that text is stored, alerted on or put into an LLM prompt.

## Gates on risky actions

### ExternalOperationGate

[ExternalOperationGate](https://github.com/JKHeadley/instar/blob/main/src/core/ExternalOperationGate.ts) adds LLM-supervised safety to operations on external services. It tells safe operations, such as reading email, apart from destructive ones, such as deleting hundreds of messages. It was built after an agent deleted more than 200 emails and ignored repeated "stop" commands.

### InputGuard

[InputGuard](https://github.com/JKHeadley/instar/blob/main/src/core/InputGuard.ts) defends against injected messages from other conversations. It checks a message's provenance tags, filters known injection patterns, and runs a background topic-coherence review. It warns rather than blocks: a suspicious message still reaches the session, with a warning attached.

### PromptGuard

[PromptGuard](https://github.com/JKHeadley/instar/blob/main/src/core/PromptGuard.ts) defends LLM conflict resolution against prompt injection. It sets clear prompt boundaries, filters known injection patterns, expects structured JSON output, and falls back to the deterministic tier when the output looks suspect.

### AutoApprover

[AutoApprover](https://github.com/JKHeadley/instar/blob/main/src/core/AutoApprover.ts) answers prompts that the prompt gate has auto-approved by sending the response into the tmux session, and logs each action to an append-only trail. It fails closed: if the send or the log fails, the prompt is not approved and goes to the operator instead.

### GithubOwnerApproval

[GithubOwnerApproval](https://github.com/JKHeadley/instar/blob/main/src/core/GithubOwnerApproval.ts) approves a code-owner pull request after the owner's Face ID tap. It checks that the pull request is still open and at exactly the head the owner saw. It then records the approval through the owner's signed-in browser profile and reads GitHub's reviews to confirm it. Secrets go to the script on stdin only.

### UpdateGate

[UpdateGate](https://github.com/JKHeadley/instar/blob/main/src/core/UpdateGate.ts) decides whether the server can restart for an update. Only healthy sessions that are producing output block a restart, and they are never killed for one. The gate waits for as long as they exist and sends warnings at its configured thresholds.

### CrashLoopPauser

[CrashLoopPauser](https://github.com/JKHeadley/instar/blob/main/src/monitoring/CrashLoopPauser.ts) detects a job that keeps crashing and pauses it. That stops the wasted runs and the noise while the cause is investigated. Pausing does not give up on the job.

### CredentialRepointingLivetest

[CredentialRepointingLivetest](https://github.com/JKHeadley/instar/blob/main/src/core/CredentialRepointingLivetest.ts) holds the orchestration and verdict logic for the live credential re-pointing test battery. That battery decides whether the feature moves from dry run to live. It exchanges real credentials between real accounts, so it never runs in merge CI or on its own. The operator runs it with the agent.

## Multi-machine and state safety

### StateWriteAuthority

[StateWriteAuthority](https://github.com/JKHeadley/instar/blob/main/src/core/StateWriteAuthority.ts) enforces the rule that only the primary machine writes agent state files. Secondary machines send changes to the primary, and queue them locally while it is offline. Project source files are not affected.

### CoordinationProtocol

[CoordinationProtocol](https://github.com/JKHeadley/instar/blob/main/src/core/CoordinationProtocol.ts) provides work coordination between an agent's machines. That covers requests to avoid a file for a while, announcements of starting or finishing work, status queries, estimates of when another machine will be done with a file, and leadership with fencing tokens.

### OverlapGuard

[OverlapGuard](https://github.com/JKHeadley/instar/blob/main/src/core/OverlapGuard.ts) detects overlapping work through the work ledger. It responds by logging, alerting or blocking, depending on the tier, and routes notices differently when the overlap is with the same user or another one.

### BranchManager

[BranchManager](https://github.com/JKHeadley/instar/blob/main/src/core/BranchManager.ts) puts non-trivial work on short-lived task branches and merges them when the task completes, resolving conflicts through the tiered resolver. Trivial changes stay on main.

### GitStateManager

[GitStateManager](https://github.com/JKHeadley/instar/blob/main/src/core/GitStateManager.ts) optionally tracks a standalone agent's state files in git. It accepts only https, git@ and ssh remotes and re-checks the remote before every push and pull. It keeps `config.json` and, by default, relationship records out of git.

### PreCompactionFlush

[PreCompactionFlush](https://github.com/JKHeadley/instar/blob/main/src/core/PreCompactionFlush.ts) saves important context to memory before Claude Code compacts a session. On the PreCompact hook event, it reads a bounded tail of the session transcript and extracts what should survive. It runs on the server, without interrupting the agent.

### SafeYaml

[SafeYaml](https://github.com/JKHeadley/instar/blob/main/src/core/SafeYaml.ts) is a deliberately narrow YAML frontmatter parser used for project scope. It reads only top-level scalars and string arrays: no nested maps, anchors or multi-document streams.
