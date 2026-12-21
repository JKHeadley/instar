# Short Instructions for Scheduled Jobs

**Version / slug:** group-job-mode-instructions

**Date:** 2026-12-19

**Change class:** capability — ladder: entry: scheduler.jobModeInstructions

## Scope

This group contains one change. Its [individual review](job-mode-instructions.md) describes the implementation and operational limits.

## Decision points

Jobs keep their full instructions unless selected. Restricted launches preserve their current behavior. Jobs and Projects owns the first manual rollout decision on 2026-12-29. No configuration changes here.

## Review and tests

Ladder Operations reviewed the original conflict resolution and cleared the revised design document. All seven registry tests passed. The new shared screen and final review are pending.

## Rollback

Set the scheduler job-mode switch to false to return to full instructions. Each machine keeps its own verification state.

## Class-Closure Declaration

| Field | Declaration |
|---|---|
| Defect class | `unbounded-self-action` |
| Closure | `guard` |
| Enforcement | `ratchet` |
| Citation | `tests/unit/self-action-convergence.test.ts` |

The job-mode-positive-control controller exercises controlRerunDue under sustained errors. The persisted result bounds retries to one three-probe attempt per six hours for the same version and account, including after restart. The convergence test checks the minimum interval between attempts.

## Second-pass review

**Reviewer:** Ladder Operations

Ladder Operations independently reviewed the write domain of the reset route, the local check directory and test cleanup and concurred.

## Framework generality

The scheduler requests short instructions. SessionManager checks the selected framework at launch. The Claude Code adapter adds the instruction settings, prompt and session identifier through claudeHeadlessExtraFlags. A restricted launch keeps its confinement settings.

Codex CLI and Gemini CLI keep their usual instruction files. The shared launcher returns no Claude flags for either framework. The scheduler skips the Claude transcript check when short instructions were not applied. The launch test exercises this branch with Codex CLI. The same guard covers Gemini CLI and other frameworks. Each framework needs its own instruction controls and a way to verify what loaded before it can use short instructions.
