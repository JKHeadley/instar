---
title: OrphanedWorkSentinel — the silent-uncommitted-death backstop
status: implemented
tier: 1
origin: 2026-06-12 topic 22367 (operator directive — "fix the class of failures at a more fundamental level")
relates: ["#1093", "#1097 (PromiseBeacon escalation ladder)"]
eli16-overview: orphaned-work-sentinel.eli16.md
parent-principle: "Structure beats Willpower"
related-work-review-sha256: efd45f849491796bc6ddb4311b312ab320027def5cd4cb8e8b19d4dce11fea8d
---

# OrphanedWorkSentinel

## Problem

A decoupled build/autonomous session spawned to do work in an agent worktree can die mid-task with its work **uncommitted** and no PR opened (e.g. a `claude -p` session that launches tests in the background and "stands by" — the turn ends, the session exits). The work sits on disk, invisible.

The PromiseBeacon escalation ladder (#1093/#1097) rescues **registered** commitments whose owning session dies. But when nothing is registered for the code itself, it has nothing to act on. This is the gap: stranded work that no obligation represents.

## Design

A signal-only sentinel that reads stranded work straight off disk — no registration required. The pure classifier (`evaluate`) gates, cheapest-and-most-protective first:

1. owner alive (live process cwd inside, or a session/index lock) → **SKIP** (in flight)
2. no uncommitted work → **SKIP** (nothing stranded)
3. not settled (file activity within `settleMs`) → **SKIP** (paused, not abandoned)
4. else → **ORPHANED** (uncommitted + owner-dead + settled)

On an orphaned worktree the scan pass: records a durable event (`state/orphaned-work.jsonl`), raises ONE deduped agent-health attention item (dedupe key = path + content-signature; the agent-health lane routes to the calm "🩺 Agent Health" topic), and — only behind the off-by-default `preserveWork` sub-flag — writes a NON-destructive preservation patch (`git diff HEAD` + untracked list to a state-dir file; never mutates the worktree/index/ref).

It is the inverse of `AgentWorktreeReaper` (which reclaims clean + merged + idle worktrees and KEEPS anything dirty); they share `agentWorktreeGit` signal sources.

## Posture

Signal-only: records + surfaces, never deletes, never blocks. developmentAgent dark-feature gate — `enabled` OMITTED from the default, resolved by `resolveDevAgentGate` (LIVE on a dev agent, DARK on the fleet). Registered in `DEV_GATED_FEATURES`. Read surface: `GET /orphaned-work` (503 when dark).

## Tests

Unit (classifier both sides of every gate; dedupe; preserve-gating; real-git deps), integration (`GET /orphaned-work` 503-dark / 200-live), e2e (feature-alive from a booted server reflecting the live sentinel).

## Hardening note (the partner fix)

This is the structural backstop for the *recovery* side of the "follow-through dies with its session" class. The *prevention* side — a build/autonomous session must run its tests in the FOREGROUND and commit before yielding, never "stand by" for a background run — is enforced through the build/autonomous skill discipline and the autonomous completion-condition (which judges surfaced evidence, so a session that yields without committing does not satisfy "PR open + green"). The sentinel guarantees that even when prevention fails, the loss is detected and surfaced rather than silent.

## Local delivery when a cleanup process reads the list

An operator can set `monitoring.orphanedWorkSentinel.reader` to `file-only` if the cleanup process already reads the list. A named session still receives its grouped handoff. An omitted reader continues to leave findings available for a later pass. No default changes.

The worker continues to evaluate copies and return candidates. Only the server writes to `state/orphaned-work.jsonl`. Local delivery succeeds when the append succeeds. Do not mark a local row as a message sent to a session. Preserve existing path and signature deduplication across restarts. If writing fails, expose the failure through the existing scan status and retry the unsaved finding. Keep the 72-hour cutoff for letters. Include older findings in local delivery and expose all evaluations to the cleanup process. Local entries suppress duplicate local records after restart. They do not suppress an actual message if a named reader is restored.

A copy can disappear between listing and inspection. Skip a confirmed missing path. If Git cannot report status for an existing copy, keep it under review and mark counts unknown. Do not treat an unreadable checkout as clean. This change grants no authority to remove files.

Confirm that a local consumer protects a changed copy, including when the list or scan is unavailable. Roll back by restoring the original session name. The list and old entries remain in place.

## Related work

```related-work-json
{
  "observedAt": "2026-12-31T20:06:23Z",
  "paths": [
    "src/monitoring/OrphanedWorkSentinel.ts",
    "src/monitoring/orphanedWorkGit.ts"
  ],
  "keywords": [
    "OrphanedWorkSentinel"
  ],
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "locator": "evidence:projects",
      "evidence": "No exact component name in the local projects response.",
      "limit": "Only the local project view was searched.",
      "matchCount": 0,
      "matches": []
    },
    "project-registry": {
      "coverage": "partial",
      "locator": "evidence:project-roster-inventory",
      "evidence": "The roster has no exact component name.",
      "limit": "The local inventory may omit related work under other names.",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "locator": "repo:docs/specs",
      "evidence": "Searched specs mentioning this component on the release base.",
      "limit": "The local tree may omit unpublished designs.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "guard-enumeration-fail-visible.md",
          "decision": "reuse",
          "reason": "Keep the scan status visible to the cleanup process."
        },
        {
          "ref": "worktree-reaper-untracked-blindspot.md",
          "decision": "reuse",
          "reason": "Leave worktree deletion decisions with the cleanup process."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "locator": "evidence:local-remote-tracking-branches",
      "evidence": "No local origin branch name matched orphaned-work or keptedits.",
      "limit": "Branch names alone do not cover all open pull requests.",
      "matchCount": 0,
      "matches": []
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "locator": "repo:src/monitoring/OrphanedWorkSentinel.ts",
      "evidence": "Reviewed the last week of origin/main history for the scanner and Git adapter.",
      "limit": "Limited to the two paths in this review.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "#5306",
          "decision": "extend",
          "reason": "Add local recording to the existing reporting path."
        },
        {
          "ref": "#5335",
          "decision": "reuse",
          "reason": "Retain the checks for changed work."
        }
      ]
    }
  }
}
```
