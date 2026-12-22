---
title: "Record why the command guard stops a possible merge"
related-work-review-sha256: 137e74b04e59a7c1eccff29666d70c28b13035c3c11a199813e3b6c2f2ffde62
slug: merge-refusal-reasons
tier: 2
author: Echo
parent-principle: "Structure beats Willpower"
eli16-overview: docs/specs/merge-refusal-reasons.eli16.md
review-convergence: "2026-12-22T07:27:05Z"
review-iterations: 2
review-completed-at: "2026-12-22T07:27:05Z"
review-report: "docs/specs/reports/merge-refusal-reasons-convergence.md"
approved: true
approved-by: "Echo for draft following source review by Operations"
---
# Record why the command guard stops a possible merge

Harm. From December 15 UTC to the first read tonight, the Studio logged 817 merge refusals and 13 admissions. Two read-only refusals were reported at that point. Turns reported two more false matches later. The log cannot establish how many others were false matches.
Smallest change. Keep the event count and add a fixed reason and session only when the first parser row is a refusal. The command field stays empty.
Left out. No added logging after timed lookups, no decision changes, no retry of a refused operation and no change to #4951.

## Decision

Record a fixed category and session in the existing refusal log when the first parser result is a refusal. Keep command text out of this record. The parser can emit a successful target followed by a refusal. Mark the first target before any timed lookup. Later refusals still emit the original event and exit 2. Never copy command text or the raw explanation into a new row. The installation and update scripts use the same fixed categories. There is no change to the standalone template.

## Verification and rollback

Check both scripts with a failing lookup, an admission, a first-row substitution and a successful lookup followed by a parser refusal. Expect the original five events and one new detail with an empty command. Revert and refresh built-in hooks to stop the added records.

## Related work

```related-work-json
{
  "observedAt": "2026-12-22T07:27:05Z",
  "paths": [
    "src/commands/init.ts",
    "src/core/PostUpdateMigrator.ts"
  ],
  "keywords": [
    "command guard",
    "merge refusal"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "limit": "Earlier local review only, no fresh registry query.",
      "evidence": "The prior local review of #4951 did not establish registry coverage.",
      "locator": "repo:e5397139",
      "matchCount": 0,
      "matches": []
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "Earlier local review only, no fresh registry query.",
      "evidence": "The prior local review of #4951 did not establish registry coverage.",
      "locator": "repo:e5397139",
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
      "evidence": "Keep the separate recognition change intact. The logging patch applies to both bases.",
      "locator": "repo:e5397139",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#4951",
          "decision": "extend",
          "reason": "Keep the separate recognition change intact. The logging patch applies to both bases."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "limit": "Two days through the base",
      "evidence": "Use existing mock checks and retain the shipped lookup deadline.",
      "locator": "repo:1117b8fb99",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#4853",
          "decision": "extend",
          "reason": "Use existing mock checks and retain the shipped lookup deadline."
        }
      ]
    }
  }
}
```
