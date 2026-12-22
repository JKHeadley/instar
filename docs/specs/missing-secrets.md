---
title: "Fill missing logins without replacing existing ones"
related-work-review-sha256: 9ee00f4e6985e71563599244fd83ed430690ce38f32653d1ff25e7ee74b22eac
slug: missing-secrets
tier: 2
author: Echo
parent-principle: "Structure beats Willpower"
eli16-overview: docs/specs/missing-secrets.eli16.md
review-convergence: "2026-12-22T02:29:47Z"
review-iterations: 2
review-completed-at: "2026-12-22T02:29:47Z"
review-report: "docs/specs/reports/missing-secrets-convergence.md"
approved: true
approved-by: "Echo for private draft after No Security Stalls reviewed source 7a1a6e05. Release checks remain separate."
---
# Manual fill of missing logins

Harm. At least 104 ordinary entries are missing on the M5 and three on the Mini before excluding the migration key. That leaves at least 103 and two respectively for a fill.
Smallest change. An explicit manual fill uses the existing authenticated route and a signed format older receivers reject. The receiver preserves existing leaves and fills gaps in one snapshot.
Left out. Startup, ordinary rotation and persistent settings stay unchanged. No live sync.

## Request and delivery

The authenticated POST /secrets/sync-now accepts the JSON boolean missingOnly. A true value authorizes this one fill even in receive-only mode. Sync must be enabled. Missing or false keeps the normal pushEnabled requirement. A malformed value fails. Neither automatic sending nor account permissions change.

Reuse the registered online peer list, per-peer filtering and signed secret-share command. Exclude the machine identity migration group because its marker belongs only to the sender. Prefix the encrypted field with missing-only: inside the signed request. The old JSON reader rejects it before storage. Do not fall back to a rotation. Upgrade the sender first.

## Local state

After existing receiving restrictions, follow the vault's dot paths. Retain each own property and skip scalar, array or group conflicts. Save the snapshot once if it gained a leaf. The vault provides no interprocess transaction here. Run when other writers are idle. The response reports each peer's outcome and never returns values. Existing login validity and activation are separate questions.

## Verification and rollback

Exercise two fills, partial groups, conflicting shapes, the old parser, ordinary rotation and receive-only refusal. Reverting removes manual fill support. Stop using the option before downgrading the sender. Entries already added remain in place.

## Related work

```related-work-json
{
  "observedAt": "2026-12-22T02:29:47Z",
  "paths": [
    "src/core/SecretSync.ts",
    "src/core/SecretStore.ts"
  ],
  "keywords": [
    "secret sync",
    "missing-only"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "limit": "Local visible project list",
      "evidence": "No secret sync title found among 35 visible projects.",
      "locator": "evidence:projects-20261221",
      "matchCount": 0,
      "matches": []
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "Local projects endpoint only. The registry endpoint returned HTML.",
      "evidence": "No independent registry match established.",
      "locator": "evidence:project-registry-20261221",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "Specifications at delivery base",
      "evidence": "Existing sync provides rotation and peer filtering.",
      "locator": "repo:docs/specs/cross-machine-secret-sync-spec.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "cross-machine-secret-sync-spec",
          "decision": "extend",
          "reason": "Keep rotation and use the same signed command for explicit fills."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "Private checkout refs only. No remote in the private worktree.",
      "evidence": "No matching secret-sync or fill-missing branch visible locally.",
      "locator": "repo:34ed650e",
      "matchCount": 0,
      "matches": []
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "limit": "Two days of local history through the base",
      "evidence": "No changes to SecretSync.ts or SecretStore.ts over that interval.",
      "locator": "repo:34ed650e",
      "matchCount": 0,
      "matches": []
    }
  }
}
```
