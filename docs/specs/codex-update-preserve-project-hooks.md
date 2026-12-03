---
title: "Preserve Codex project hook registrations during update"
slug: "codex-update-preserve-project-hooks"
author: "Engine Feature Optimization"
parent-principle: "Verify the State, Not Its Symbol"
review-convergence: "2026-12-02T07:07:53.669Z"
review-iterations: 4
review-completed-at: "2026-12-02T07:07:53.669Z"
review-report: "docs/specs/reports/codex-update-preserve-project-hooks-convergence.md"
related-work-review-sha256: ca4ad312fdac4818f5f7bfd6dc81fb714fd97ad211bfb77ee5425cdb45c2edec
cross-model-review: "codex-cli:gpt-6.2-astra (degraded: timeout)"
single-run-completable: true
frontloaded-decisions: 3
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "Engine Feature Optimization after internal convergence, cross-model review and Chief approval of the update-only scope"
---
# Preserve Codex project hook registrations during update

## Problem

The Codex post-update migration refreshes installed hook scripts and also replaces registration groups in the project hooks file. When a group contains Instar and custom commands, replacing that group can drop the custom registrations. The Studio has a mixed group and its upgrade is held pending preservation evidence.

## Scope

Remove the project registration and trust changes from the post-update migration. Continue refreshing the built-in scripts. An existing registration file stays byte-for-byte intact, including custom entries and their position. A missing registration file stays absent. Fresh setup still registers hooks through the existing installer, and the repair makes no change to the installation or refresh entry points.

S1a, the existing Codex hooks preserve-and-report design, also separates observation and update from registration mutation. This urgent repair reuses that update-only direction. S1a’s broader inspection and setup work remains separate.

## Decision points touched

| Decision | Classification | Basis | Evidence |
| --- | --- | --- | --- |
| Update registration | invariant | basis: enumerable-domain | evidence: The candidate migrator never opens or arms project registrations. |
| Existing updater path | invariant | basis: irreversible-consequence | evidence: Pin the executable and prevent the old process from writing mixed registrations in the approved install path. |
| Live boot | invariant | basis: irreversible-consequence | evidence: Admit only an exact package, independently rehearsed safe route, and working existing guard slots. |

## Frontloaded Decisions

1. Remove registration writes and implicit trust changes from the candidate migration.
2. Keep the existing setup entry points and preserve absent registrations.
3. Hold Studio if an unsafe prior fallback cannot be fenced or the first boot changes bytes or guard behavior.

## Maturation plan

- **test-agent-live:** Run the normal prior updater, forced fallback and first-boot fixtures independently and observe an actual trusted Codex guard.
- **dev-agent-live:** Stewardship observes the exact eligible route on Studio after Identity clearance, then records version, lease, hook bytes, trusted slots and listener observations.
- **fleet:** Publish through the normal guarded workflow. The corrected migrator preserves each installation’s hook registration.
- **graduation criterion:** Exact package identity, unchanged custom bytes and positions, unchanged trust choices, working trusted guard, and all older registration writers tested or fenced for the admitted route.
- **dark-window:** Hold the live Studio update until its exact artifact and intended route clear rehearsal.
- **ladder:** not applicable: correction to existing migration behavior.

## Related work

```related-work-json
{
  "observedAt": "2026-12-02T06:50:11Z",
  "paths": [
    "src/core/PostUpdateMigrator.ts",
    "src/core/installCodexHooks.ts"
  ],
  "keywords": [
    "Codex hooks",
    "S1a",
    "hook preservation"
  ],
  "mergedLookbackHours": 72,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "locator": "evidence:local-projects-api",
      "evidence": "Attempted GET /projects during preflight and used the known S1a handoff.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "S1a hook preservation",
          "decision": "reuse",
          "reason": "Reuse its update-only preservation decision."
        }
      ],
      "limit": "Local project API timed out."
    },
    "open-specs": {
      "coverage": "checked",
      "locator": "repo:docs/specs",
      "evidence": "Searched the repository specs and read the available S1a preservation design.",
      "matchCount": 3,
      "matches": [
        {
          "ref": "codex-hooks-preserve-and-report",
          "decision": "reuse",
          "reason": "Use the narrow update behavior. Broader setup and reporting are outside this repair."
        },
        {
          "ref": "lifeline-version-skew-recovery",
          "decision": "reuse",
          "reason": "Use the older lifeline and reinstall recovery inventory when determining which writers to exercise or fence. No lifeline code changes."
        },
        {
          "ref": "auto-updater-restart-activation-visibility",
          "decision": "reuse",
          "reason": "Use the existing distinction between installation and runtime activation when reviewing the first-boot receipt."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "evidence": "Searched open GitHub PR titles for Codex hooks, then titles and bodies for first boot, PostUpdateMigrator and registration. A separate reinstall, shadow install and restart recovery query found no additional relevant rows.",
      "matchCount": 3,
      "matches": [
        {
          "ref": "#4160",
          "decision": "set-aside",
          "reason": "Fresh setup registry changes are outside this repair."
        },
        {
          "ref": "#4152",
          "decision": "set-aside",
          "reason": "Fresh setup UserPromptSubmit registration is outside this repair."
        },
        {
          "ref": "#1605",
          "decision": "set-aside",
          "reason": "SQLite dependency repair is outside this hook-only change; recovery remains in the rehearsal scope."
        }
      ],
      "limit": "Search covers named terms and at most 20 results."
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "locator": "repo:src/core/PostUpdateMigrator.ts",
      "evidence": "Reviewed candidate ancestry and recent path history for the migrator, installer, UpdateChecker, AutoUpdater and server startup.",
      "matchCount": 4,
      "matches": [
        {
          "ref": "#4174",
          "decision": "reuse",
          "reason": "It already fixes the Studio listener delay and is included in the pinned base."
        },
        {
          "ref": "#4161",
          "decision": "reuse",
          "reason": "The base already contains the managed Local Verify changes."
        },
        {
          "ref": "#4134",
          "decision": "set-aside",
          "reason": "Fresh setup registration is outside the migration-only scope."
        },
        {
          "ref": "#4163",
          "decision": "set-aside",
          "reason": "The updater process deadline is inherited. Rehearsal still injects a failed child migrate to test the old fallback."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "locator": "evidence:local-project-map-api",
      "evidence": "Attempted GET /project-map?format=compact. Coordinated the rollout with Scaling, Throughput and Stewardship.",
      "matchCount": 0,
      "matches": [],
      "limit": "Project-map endpoint timed out."
    }
  }
}
```

## Verification

The disposable migration fixture checks mixed-file byte equality after repeated updates, built-in script refresh, and absent registration. The existing sign-in guard lifecycle fixture seeds the Codex registration through the shared setup installer, compares its bytes after migration, and verifies the guard still refuses the destructive launch before any profile is created. Studio Node 22 compilation and all five named cases passed on source and test tree 5c22a7b64a437a4c2afa61ef044bc4965299b081.

A disposable 1.3.2170-to-candidate rehearsal uses independently seeded instances for the normal old-updater path, its forced unexpected child-migration failure, and candidate first boot with the old migration marker. Record the exact executable and version, whether fallback ran, and custom bytes and position before and after every phase. The old updater normally invokes the new shadow CLI. An unexpected child failure can invoke the old in-memory migrator and rewrite the file. This is a negative control. Disqualify the automatic route if it mutates the fixture. Any alternate attended install must explicitly quiesce the old updater and its recovery paths, verify the exact candidate package, and be independently rehearsed through first boot before live clearance.

An existing registered but untrusted or disabled hook stays in that state. This repair does not retry auto-arm after setup. Seed separate untrusted and disabled registrations on a disposable project with setup already complete; verify both states after migration and first boot. Verify the existing trusted and enabled slots before and after the admitted route and exercise an actual Codex invocation in the isolated fixture. If registration or trust is missing, keep Studio held for a separately reviewed owner repair.

## Recovery

Clear only the exact route that will run on Studio. If the forced old fallback changes registration bytes, reject automatic update. An alternate attended route can clear independently only if it proves the older updater and every path into setup or reinstall are inactive or unreachable from quiescence through first boot. For each allowed recovery trigger, exercise the trigger on a separate mixed fixture and compare exact bytes, or record the fence that excludes it. An untested reachable writer holds the proposed route. Before an admitted live transition, save the original registration bytes or record its absence. If it changes unexpectedly, keep subsequent starts paused, restore the original state, and verify it. If the corrected migration itself regresses, pause the rollout and ship a higher patch with a reviewed correction.

## Studio post-boot observation

Capture the 1.3.2170 slow-sync baseline before shutdown or retain an existing trace with ordinary input. After the admitted update, confirm that the final source includes #4174 and #4161. Compare a bounded observation around ordinary tmux input before and after boot. Inspect events attributed to the two sleep calls in the 1.3.2170 `SessionManager.performTmuxInjectionEffect` implementation, at installed lines 9597 and 9608. Match by function and operation because line numbers can move between versions. Record the observation window, input count, matching synchronous sleep count, summed duration reported by the slow synchronous subprocess recorder, and that duration divided by the observed ordinary tmux injection count. Use the same filter and duration field for both windows. This measures blocking synchronous calls, not elapsed asynchronous sleep. If the window has no ordinary input, extend the observation before closing the check.

## Open questions

*(none)*
