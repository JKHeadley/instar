---
title: "Defer failed update migration to candidate startup"
slug: "update-defer-failed-candidate-migration"
author: "Engine Feature Optimization"
parent-principle: "Verify the State, Not Its Symbol"
approved: true
approved-by: "Engine Feature Optimization for the scoped updater correction, after Identity review and Chief authorization to combine"
review-convergence: "2026-12-02T08:10:42.446Z"
review-iterations: 4
review-completed-at: "2026-12-02T08:10:42.446Z"
review-report: "docs/specs/reports/update-defer-failed-candidate-migration-convergence.md"
related-work-review-sha256: f152041a318eb3783ae13284ecbafa108ceef474b776486d9066b2c8282cbc72
cross-model-review: "codex-cli:gpt-6.2-astra (completed; startup replay proof pending separately)"
single-run-completable: true
frontloaded-decisions: 3
cheap-to-change-tags: 0
contested-then-cleared: 0
---
# Defer failed update migration to candidate startup

## Problem

After a new shadow install is promoted, the updater runs its CLI migration. If that child fails, the previous process currently imports and runs its own PostUpdateMigrator. A disposable 1.3.2170 fixture proved that the fallback can remove custom Codex registrations even when the candidate's own migrator preserves them.

## Decision points touched

| Decision | Classification | Basis | Evidence |
| --- | --- | --- | --- |
| Candidate migration fails | invariant | basis: irreversible-consequence | evidence: Report the failure without instantiating the running updater's migrator. |
| Candidate startup | invariant | basis: enumerable-domain | evidence: Keep the already-promoted package and leave the previous migration marker for the installed startup to reconcile. |
| Legacy clients | invariant | basis: irreversible-consequence | evidence: A candidate cannot cancel a fallback in a process that already loaded old code. Stable publication stays subject to separate containment. |

## Frontloaded Decisions

1. The candidate CLI remains the only migration executable invoked from the updater.
2. A rejected child invocation or non-JSON result after promotion means the updater could not confirm migration. Leave the existing startup marker and startup behavior alone. Structured migration warnings keep their existing behavior. The update uses the exact promoted CLI with its explicit target and never retries via PATH or without that target.
3. Do not lift stable publication on the basis of this patch alone.

## Maturation plan

- **test-agent-live:** Force the child subprocess to fail and check the running migrator call count, original hook bytes, previous migration marker, exact invocation and restart result.
- **dev-agent-live:** Rehearse candidate startup on a disposable machine and observe the actual migration run, clean result and expected state. Health and a changed marker alone do not prove clean migration.
- **fleet:** Correct newly running updaters. Older clients require separate release containment and an attended safe transition where applicable.
- **graduation criterion:** Publish only after normal verification, and remove legacy-client holds only after Identity confirms containment.
- **dark-window:** Stable publishing remains held while the older-client exposure is unresolved.
- **ladder:** not applicable: correction of an existing installer failure branch.

## Related work

```related-work-json
{
  "observedAt": "2026-12-02T07:45:55Z",
  "paths": [
    "src/core/UpdateChecker.ts",
    "src/core/AutoUpdater.ts"
  ],
  "keywords": [
    "migration fallback",
    "installed startup",
    "Codex hooks"
  ],
  "mergedLookbackHours": 72,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "locator": "evidence:projects-api",
      "evidence": "Read project registry response for stewardship, verification and engine work.",
      "matches": [
        {
          "ref": "Machine stewardship",
          "decision": "reuse",
          "reason": "Stewardship owns disposable and live installation evidence."
        }
      ],
      "matchCount": 1
    },
    "open-specs": {
      "coverage": "checked",
      "locator": "repo:docs/specs",
      "evidence": "Read updater startup/activation and exact test-machine version specifications.",
      "matches": [
        {
          "ref": "auto-updater-restart-activation-visibility",
          "decision": "reuse",
          "reason": "Explicitly distinguish package promotion from activation."
        },
        {
          "ref": "test-machine-version-self-heal",
          "decision": "reuse",
          "reason": "Preserve existing exact-version installation gate."
        }
      ],
      "matchCount": 2
    },
    "open-prs": {
      "coverage": "partial",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "evidence": "Searched titles/bodies for UpdateChecker and migration fallback, then inspected the related hook preservation PR.",
      "matches": [
        {
          "ref": "#4204",
          "decision": "extend",
          "reason": "That PR corrects the candidate migration; this change stops future old-process fallback."
        }
      ],
      "matchCount": 1,
      "limit": "Initial search capped at 20 and uses terms. The exact last-migrated-version search found no open PR."
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "locator": "repo:src/core/UpdateChecker.ts",
      "evidence": "Read previous 72 hours of updater path history and searched marker changes in CLI, server startup and PostUpdateMigrator. The marker search found no recent edits.",
      "matches": [
        {
          "ref": "#4163",
          "decision": "reuse",
          "reason": "Keep bounded subprocess execution."
        },
        {
          "ref": "#4102",
          "decision": "set-aside",
          "reason": "No change to verifier cohort selection or admission."
        }
      ],
      "matchCount": 2
    },
    "project-registry": {
      "coverage": "partial",
      "locator": "evidence:project-map-api",
      "evidence": "Attempted the compact project-map endpoint and recorded the Chief assignment.",
      "matches": [],
      "matchCount": 0,
      "limit": "Compact endpoint returned non-JSON on both attempts."
    }
  }
}
```

## Verification

The focused test drives UpdateChecker.applyUpdate with a shadow install, failed child, and successful exit with malformed stdout. For each valid target it checks one exact candidate invocation with that target, no call to the previous migrator, unchanged registrations and previous migration marker, and a restart-needed result. The `migrate` action in `src/cli.ts` reads the previous marker for upgrade guides and never writes the marker. The server startup in `src/commands/server.ts` owns recording its installed version after its migration returns. When the previous marker differs, the existing startup behavior attempts migration again. If the candidate version was already recorded by startup, it skips that migration even when the prior attempt reported warnings. The patch changes neither branch. Warnings remain visible in startup output. Promotion success makes no readiness or whole-migration idempotence claim. Where previous warnings or interruption leave readiness uncertain, require independent exact-route proof or keep activation held.

The rollout rehearsal starts with a stale marker and a mixed Codex registration. It checks two failure shapes, interrupted child after a disposable managed-script write and successfully completed child with malformed stdout. For each it records the candidate executable and version, the pre-start marker, startup migration result and final marker, and checks that the mixed registration keeps its complete bytes and positions throughout. Compare the affected managed script’s final bytes and permissions with a clean candidate migration from the same fixture. The preservation property depends on the hook repair in #4204. This source patch does not by itself qualify any deployed version's upgrade route.

## Rollback

Use a higher correction if candidate startup behavior regresses. Returning to an older updater would reintroduce its fallback. Keep the stable publication hold pending independent legacy containment.

## Open questions

*(none)*
