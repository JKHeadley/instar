---
title: "Latest Codex model defaults"
slug: "latest-codex-model-defaults"
author: "Echo"
parent-principle: "Verify the State, Not Its Symbol"
approved: true
approved-by: "Echo, after reviewing the six-round launch-scope convergence report"
review-convergence: "2026-11-24T02:21:37.374Z"
related-work-review-sha256: 2e4b401a25be432b68cc4eb635d7c11cbb7cf947025dbb30cc35d7f265fdb583
review-iterations: 6
review-completed-at: "2026-11-24T02:21:37.374Z"
review-report: "docs/specs/reports/latest-codex-model-defaults-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 4
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Latest Codex model defaults

## Problem statement

Codex conversations need a default that follows reviewed releases within a selected family. People must be able to keep an exact pin. Operators set machine-specific pins in the local config file, which is loaded when the server starts.

The design applies [Verify the State, Not Its Symbol](../INSTAR-DESIGN-PRINCIPLES-AND-LESSONS.md) to config and catalog evidence. The [multi-machine standard](../STANDARDS-REGISTRY.md) applies to the release-provided default and preserved topic pins.

## Proposed design

### A. Launch defaults

Resolve `latest:sol` and `latest:astra` at use time against the Codex entries in the reviewed manifest packaged with Instar. The built-in default is `latest:sol`. Ordering compares numeric major and minor versions within one family and excludes preview and retired entries. The packaged manifest can be cached for the process lifetime. It establishes the supported release list, while installed CLI compatibility and account quota checks still apply at launch. A selector uses the existing older-CLI mapping when the newest release is incompatible, including GPT-6.2 Sol to GPT-6 Sol and GPT-6.2 Astra to GPT-6 Astra. Exact pins retain the existing CLI compatibility behavior. Resolve the effective selector after applying the config layer. If either the inherited built-in selector or a saved selector cannot resolve, the dashboard, topic profile and both cloud launch paths use the existing built-in balanced model and the agent logs the degraded state. Catalog releases must carry compatibility evidence and extend the existing older-CLI mapping where needed. A missing catalog leaves exact pins usable. No scan result is admitted to the packaged list without normal manifest review.

Explicit caller and topic model choices, including local model bindings, keep precedence. Existing exact framework defaults are treated as pins because older records do not distinguish generated values from deliberate choices. A resolved stale framework pin remains in force and produces a deduplicated agent-side log warning. The config loader preserves the saved override map and keeps an absent map absent. The topic profile, dashboard and both launch paths apply the built-in selector at read time through a shared runtime helper. The existing SEC-151 fence reserves `sessions.frameworkDefaultModels` for operator config file edits. Bearer API writes remain fenced because these settings choose the model used by sessions. Equivalent releases use the same packaged default.

### Delivery scope and rollback

This implementation covers new launches and the existing local configuration boundary. Existing-agent scan migration, agent-wide policy distribution and automatic session switching are tracked in the [continuation design](latest-codex-model-defaults-continuation.md). Restoring an exact local config pin selects that model for future launches subject to the existing launch policies.

## Decision points touched

- Family sorting and source precedence — invariant; basis: enumerable-domain; evidence: Operator settings, reviewed release IDs, and numeric ordering define a closed selection domain.
- Operator-only writes — invariant. The existing SEC-151 fence rejects bearer writes and preserves the saved and loaded defaults.

## Multi-machine posture

The packaged model catalog and built-in selector are unified by release. Topic pins continue through the existing Topic Profile transfer path. The existing machine override remains explicitly machine-scoped and visible to the existing default-model coherence check. Each machine applies its own CLI compatibility and account checks at launch. A conversation can inherit a different model after moving to a machine with a different explicit override. The existing coherence implementation registers the raw `defaultModel.codex-cli` policy in `src/core/machineCoherenceManifest.ts` and prohibits automatic direction for default-model rows in `src/monitoring/machineCoherenceEpisodeManager.ts`. It compares the configured selector or exact pin, independently of the model each local CLI can launch. The operator sets the override on the intended machine. An agent-wide preference would be a separate operation with an authoritative revision, as described in the continuation design.


## Frontloaded Decisions

1. Preserve ambiguous exact framework defaults as pins.
2. Resolve family selection for new launches from the reviewed catalog. Keep network observations informational.
3. Keep local config overrides machine-scoped.
4. Preserve the existing SEC-151 write boundary.

## Verification

Prove launch and HTTP behavior with explicit and inherited selections, older CLI fallback, and local-model precedence. Verify a missing packaged catalog with both the built-in selector and an explicit pin. Verify that operator config loading preserves sibling pins and a bearer write leaves saved and loaded settings intact.

## Maturation plan

- **test-agent-live:** Use the authenticated lifecycle harness, a synthetic catalog failure and the older-CLI mapping tests before committing.
- **dev-agent-live:** The release owner verifies the first new unpinned launch, exact pin and scoped override on a development install during normal Local Verify.
- **fleet:** Ships through the normal release once Local Verify passes. Existing exact pins retain priority.
- **graduation criterion:** Verify the actual new launch model, the profile and the coherence advertisement after an operator config edit and server restart, and verify that a refused bearer write preserves the previous selection.
- **dark-window:** None. The selected scope is a new-launch configuration default and has no session-switch actuator.
- **ladder:** not applicable: launch default ships with the release and adds no rollout flag

## December 1 scope decision

The Chief of Staff confirmed that automatic selection and operator-configured pins satisfy the requested outcome. The bearer write in the earlier review scope was removed to preserve SEC-151.

## Related work

```related-work-json
{
  "observedAt": "2026-12-01T14:19:01Z",
  "paths": [
    "src/core/Config.ts",
    "src/config/bearerConfigWrite.ts",
    "scripts/model-registry-freshness.manifest.json"
  ],
  "keywords": [
    "Codex model defaults",
    "latest reviewed model",
    "SEC-151"
  ],
  "semanticScope": "Launch-time Codex model policy and operator authority over machine defaults",
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "locator": "evidence:engine-feature-optimization",
      "coverage": "partial",
      "evidence": "Chief of Staff confirmed CMT-121 belongs to Engine Feature Optimization.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "CMT-121",
          "decision": "extend",
          "reason": "Complete the moving launch default in the owning project."
        }
      ],
      "limit": "Other active projects were not available in the matching registry results."
    },
    "open-specs": {
      "locator": "repo:docs/specs/latest-codex-model-defaults-continuation.md",
      "coverage": "partial",
      "evidence": "Reviewed the existing launch spec and its linked continuation design.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "docs/specs/latest-codex-model-defaults-continuation.md",
          "decision": "set-aside",
          "reason": "Fleet policy and running-session reconciliation remain outside this launch change."
        }
      ],
      "limit": "Scoped to the adjacent design named by the PR."
    },
    "open-prs": {
      "locator": "https://github.com/JKHeadley/instar/pull/3737",
      "coverage": "partial",
      "evidence": "Verified the open PR directly and searched open PRs for the phrase Codex model default.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#3737",
          "decision": "extend",
          "reason": "Continue the existing implementation and remove the conflicting bearer-write feature."
        }
      ],
      "limit": "Phrase search is scoped to the affected feature."
    },
    "recently-merged-prs": {
      "locator": "https://github.com/JKHeadley/instar/pull/3613",
      "coverage": "checked",
      "evidence": "Inspected the last fourteen days of main history for the config loader, model catalog and bearer fence.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "#3613",
          "decision": "reuse",
          "reason": "Keep model overrides behind the reviewed operator-only fence."
        },
        {
          "ref": "#3326",
          "decision": "reuse",
          "reason": "Use the reviewed Sol and Astra models in the packaged catalog."
        }
      ]
    },
    "project-registry": {
      "locator": "evidence:engine-feature-optimization-move",
      "coverage": "partial",
      "evidence": "Checked the November 30 project handoff and queried the local registry. The handoff identifies CMT-121 and its release date.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "Engine Feature Optimization",
          "decision": "reuse",
          "reason": "Keep the work in its existing release track."
        }
      ],
      "limit": "No matching project entry was returned by the registry title query."
    }
  }
}
```

## Open questions

*(none)*
