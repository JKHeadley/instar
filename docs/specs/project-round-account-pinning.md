---
title: "Keep project round launches on the selected account"
slug: "project-round-account-pinning"
author: "echo"
eli16-overview: "docs/specs/project-round-launch.eli16.md"
parent-principle: "Structure beats Willpower"
lessons-engaged:
  - "P2: reuse the existing account selector as the decision-maker."
  - "P4/L7: use observable fixture launches and report the exact tree and its evidence."
  - "L13: keep the project workdir explicit."
  - "L16: require the existing optimistic-concurrency write before dispatch."
review-convergence: "2026-12-05T01:38:38.120Z"
review-iterations: 6
review-completed-at: "2026-12-05T01:38:38.120Z"
review-report: "docs/specs/reports/project-round-account-pinning-convergence.md"
related-work-review-sha256: 913719fef2cf7161e3383bf3a537f41ed79e87e64b82df322a0989bf4d1cabe4
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 4
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "Echo after the six-round review and exact publication-rule readback"
---

# Keep project round launches on the selected account

## Problem statement

PR #3791 launches a direct child so a project round can honor its conversation profile and record the actual exit. The direct path has drifted from the regular headless path. It omits the resolved Codex model from account placement and can ignore the leased account's credential store. A Claude child can inherit a competing credential or provider despite having a selected pool home. On main the branch also conflicts in the framework import.

## Proposed design

- Preserve both sides of the import and the existing project owner, version, halt, membership, and completion checks.
- Mark a new autonomous background round as routine and pass its resolved model to the existing Codex selector. The manual project start schedules that same new background work, so both automatic and manually scheduled starts use the same policy. Existing jobs, session resumes and explicit account pins keep their own placement paths. Local Codex providers bypass subscription selection. A selected lease calls SessionManager's shared applyLeasedCodexLaunchSettings helper for file-backed argv and OpenAI environment overrides, exactly as ordinary headless launches do. If the initial selector refuses, the existing placement method throws before it returns any launch; the runner records a start failure. If it takes no position, the existing normal headless configuration applies. A non-leased Codex pin keeps its previous home and arguments. It lacks the file-storage argument and keeps other inherited OpenAI route settings while the direct launcher clears the API key.
- The poller dispatches only after the version-checked bookkeeping write returns the next version, incremented count and consumed round marker for the admitted owner and repository. An unchanged task-flow projection is a refused dispatch even when the write call resolves. Pass the owner field and repository from the preflight record to the executor. Require those values at executor entry and before each launch. A legacy ownerless project still works while it remains ownerless. An observed difference in owner or repository refuses a new child under the old admission. A version mismatch always discards the prepared launch. If the final read sees only a version change and the observed owner and repository still match, the runner prepares again using the current record. The existing snapshot retry loop remains responsible for retries and checks the halt marker on every pass. This repair adds no retry trigger. Continuous version churn can leave the existing loop waiting for a stable snapshot without starting a child. The launch fence uses the local replica and does not track unseen ownership transitions across hosts or after spawn. It does not rebook a consumed request or change how a prior child’s eventual verdict is reported.
- After asynchronous round preparation, validate the project ownership and version before launching. If the project version changed, retry with the new topic's profile. In the same event-loop turn as spawn, reselect any Codex lease using the same placement context and require the same account and current home with unexpired initial and fresh leases. This synchronous selector reads local placement and credential-location state and does not modify the project tracker. No await separates the final tracker read, the synchronous account check or process creation. This is a pre-spawn read of the local tracker, with the existing project record as authority. A refusal uses existing start-failure reporting without choosing a default account.
- A selected Claude pool account uses the resolved local login home. Remove inherited Claude and Anthropic credentials, gateway overrides and documented alternative provider selectors only in this pinned child environment. An unpinned child keeps the existing configured OAuth helper and inherited behavior. The launcher omits the server-configured and inherited OAuth values in this pinned path. A normal CLI settings source can still supply a credential through its own configured helper. This repair does not inspect or disable that helper or independently attest which account the CLI authenticates. Any authentication failure from the CLI is recorded by the existing child diagnostics. It neither changes stored credentials nor adds a selector.
- Exercise the real launch preparation with synthetic child executables. Verify the leased and ordinary Codex argv and environment, local provider bypass, a changed lease refusing before spawn, pinned and unpinned Claude behavior, an actual rebind launch using the new profile only, a lost bookkeeping write, an unchanged persistence reply, a stale executor owner, and a changed target repository. The fixtures prove preparation and process behavior. The existing HTTP and scheduled lifecycle tests exercise the real poller and session manager with a synthetic executable. Shared verification will run those lanes. Actual Claude provider credential precedence will not be inferred from the synthetic result.

## Decision points touched

| Decision | Classification | Why |
| --- | --- | --- |
| Account selection | invariant; basis: enumerable-domain; evidence: SessionManager.codexHeadlessPlacement applies the existing selector response | The existing placement authority receives the model and routine status. The round contributes inputs and applies its result. |
| Project rebind and ownership | invariant; basis: irreversible-consequence; evidence: ProjectAutoAdvancePoller and ProjectRoundExecution reject a stale dispatch before child process creation | The successful bookkeeping write and preflight admission bind owner and repository. A version change discards the prepared child. A retry uses the newer snapshot if the owner and repository still match. |
| Lease live check | invariant; basis: enumerable-domain; evidence: SessionManager.assertCodexLaunchLease compares the selected account, resolved home and both expiries | Exact account, home and expiry are required. A changed lease refuses at the same boundary as ordinary headless launches. |
| Pinned Claude child environment | invariant; basis: enumerable-domain; evidence: SessionManager.prepareProjectRoundLaunch removes a fixed list of inherited overrides only for the selected Claude child | The launch passes the selected home and no competing inherited credential or provider override. Only that child's environment is stripped. |

## Multi-machine posture

The existing project record and ownership mechanism keep the coordinated round state. The child and credentials stay with the host that owns and launches the round.

- machine-local-justification: physical-credential-locality

## Rollback

Revert the source repair. No migration, login edit, or account transfer is required.

## Frontloaded decisions

- Preflight binds ownership and repository for the lifetime of this launch admission.
- A routine project worker includes new autonomous work scheduled automatically or manually through the same poller.
- The pinned Claude guard covers inherited environment precedence. CLI-native authentication and its existing diagnostics retain their normal scope.
- Review and test the direct launch with synthetic credentials, and use the shared lanes for HTTP and scheduled lifecycle verification.

## Maturation plan

- **test-agent-live:** Run the focused Mini unit turn and the shared verification lanes on the exact pull request head. The synthetic worker must show the expected model, home and launch or refusal. The HTTP and scheduled lifecycle tests exercise the same executor through its production wiring.
- **dev-agent-live:** On the next ordinary Echo rollout, confirm the running build includes the repair and inspect the next authorized project round's outcome for launch failure or the expected profile. Use existing diagnostics and avoid logging credentials.
- **fleet:** Use the normal release gates after the shared lanes pass and Echo's ordinary rollout is healthy.
- **graduation criterion:** Require the booked, HTTP and lifecycle checks and observe an eligible authorized round launch with the expected profile on the development build before graduating. An explained refusal verifies reporting only. An unexpected refusal holds fleet expansion pending diagnosis and a successful eligible launch.
- **dark-window:** None. The change is a correction to the existing launch path.
- **ladder:** not applicable: this correction adds no feature switch

## Open questions

*(none)*

## Related work

```related-work-json
{
  "observedAt": "2026-12-05T01:10:16Z",
  "paths": [
    "src/core/SessionManager.ts",
    "src/core/ProjectRoundExecution.ts",
    "src/core/ProjectAutoAdvancePoller.ts"
  ],
  "keywords": [
    "project round launch",
    "account pinning",
    "routine Codex placement"
  ],
  "mergedLookbackHours": 1080,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "evidence": "The Jobs and Projects owner supplied the active conflict handoff, branch pin and account instructions.",
      "locator": "evidence:jobs-projects-20261124/pr3791-account-pinning-repair.md",
      "matches": [
        {
          "ref": "Jobs and Projects launch repair",
          "decision": "extend",
          "reason": "Use the existing PR and Studio Turns repair lane."
        }
      ],
      "matchCount": 1,
      "limit": "This identifies the owning active project. The CLI cross-project claim scan could not start because its installed dependencies are incomplete."
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "Read relevant project and subscription specs in the pinned source tree and checked approval and related-work stamps.",
      "locator": "repo:docs/specs/PROJECT-SCOPE-SPEC.md",
      "matches": [
        {
          "ref": "PROJECT-SCOPE-SPEC",
          "decision": "reuse",
          "reason": "Keep its owner, version, and round completion authorities."
        },
        {
          "ref": "confined-spawn-subscription-reroute",
          "decision": "reuse",
          "reason": "Keep the established selected-home principle. Direct rounds do not use its confinement state machine."
        },
        {
          "ref": "skill-driven-signin-repair",
          "decision": "reuse",
          "reason": "Use the existing credential slot resolver for a selected account."
        }
      ],
      "matchCount": 3
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "GitHub search for project round launch and direct read of open PR #3791 at 0279701a.",
      "locator": "https://github.com/JKHeadley/instar/pull/3791",
      "matches": [
        {
          "ref": "PR #3791",
          "decision": "extend",
          "reason": "Repair the existing branch and preserve its launch and diagnostics scope."
        }
      ],
      "matchCount": 1
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "Inspected main history for both source paths and the merged routine-placement publication.",
      "locator": "repo:dce62e0b13",
      "matches": [
        {
          "ref": "PR #3718",
          "decision": "reuse",
          "reason": "Share the shipped headless placement inputs, lease controls, and credential-store settings."
        },
        {
          "ref": "PR #4050",
          "decision": "reuse",
          "reason": "Preserve the existing framework-safe target selection authority."
        },
        {
          "ref": "PR #4209",
          "decision": "reuse",
          "reason": "Keep the Antigravity framework import used by main."
        },
        {
          "ref": "PR #4226",
          "decision": "reuse",
          "reason": "Preserve all landed paired-agent changes from the replacement base."
        }
      ],
      "matchCount": 4
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "The authenticated project listing returned 32 records. The returned titles did not identify this repair by the queried terms. The owning session directly confirmed its custody and branch.",
      "locator": "evidence:jobs-projects-20261124/pr3791-account-pinning-repair.md",
      "matches": [],
      "matchCount": 0,
      "limit": "The title-based registry read does not cover related work stored only in project notes or without matching titles."
    }
  }
}
```
