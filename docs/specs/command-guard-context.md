---
title: "Recognize literal commands and named cleanup targets"
related-work-review-sha256: 638152bbfa038c835f3194bc80d4e3a13d1932e8f97b9b55d7d6eb3427ed83cb
slug: command-guard-context
tier: 2
author: Echo
parent-principle: "Structure beats Willpower"
eli16-overview: docs/specs/command-guard-context.eli16.md
review-convergence: "2026-12-22T05:11:25Z"
review-iterations: 2
review-completed-at: "2026-12-22T05:11:25Z"
review-report: "docs/specs/reports/command-guard-context-convergence.md"
approved: true
approved-by: "Echo for draft following source review by No Security Stalls"
---
# Command guard context

Harm. One reset in a disposable repository escaped the guard. One remote cleanup and two local commands were reported wrongly refused.
Smallest change. Use the existing command reader to distinguish literal arguments, protected targets and plain text.
Left out. No live removal, no change to installed guards, and no alternate cleanup route.

## Decision

Pass direct Python process calls containing a literal Git argument list or tuple into the existing rule check. Parse syntax without evaluation. A process search and an unrelated printed list are data. Preserve command substitution checks. Use the same condition in the template and in the two generated installation scripts.

Recognize one literal remote cleanup under an agent directory and one named local hidden-directory descendant. Keep root, whole home, parent traversal and broad wildcard refusals. For a note written with cat, recognize the simple date substitution while retaining conservative checks for other substitutions.

## Verification and rollback

Compare all three scripts and feed inert text through both host formats. Exercise refresh on update. Revert the change and refresh built-in hooks to restore the prior decisions. There is no stored state conversion.

## Related work

```related-work-json
{
  "observedAt": "2026-12-22T05:11:25Z",
  "paths": [
    "src/core/dangerousCommandAnchor.ts",
    "src/templates/hooks/dangerous-command-guard.sh"
  ],
  "keywords": [
    "command guard",
    "cleanup"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "limit": "Local visible project list",
      "evidence": "No guard title in 35 visible projects.",
      "locator": "evidence:projects-20261221",
      "matchCount": 0,
      "matches": []
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "Registry returned HTML.",
      "evidence": "No independent registry result established.",
      "locator": "evidence:project-registry-20261221",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "Specifications at base",
      "evidence": "Existing guard handles failed reads.",
      "locator": "repo:docs/specs/dangerous-command-guard-fail-closed.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "dangerous-command-guard-fail-closed",
          "decision": "extend",
          "reason": "Retain the same command reader and failure behavior."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "Local refs only",
      "evidence": "No other guard branch visible in this checkout.",
      "locator": "repo:34ed650e",
      "matchCount": 0,
      "matches": []
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "limit": "Two days through the base",
      "evidence": "Named local cleanup targets were addressed in #4920.",
      "locator": "repo:58bd81cb8f",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#4920",
          "decision": "extend",
          "reason": "Reuse exact target spans for the reported cleanup shapes."
        }
      ]
    }
  }
}
```
