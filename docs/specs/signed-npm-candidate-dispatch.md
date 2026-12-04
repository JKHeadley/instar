---
title: "Publish an exact npm candidate while stable is held"
slug: "signed-npm-candidate-dispatch"
author: "Engine Feature Optimization"
parent-principle: "Verify the State, Not Its Symbol"
approved: true
approved-by: "Engine Feature Optimization for scoped official candidate publication after Chief and Identity review"
approved: true
approved-by: "Engine Feature Optimization for scoped official candidate publication after Chief and Identity review"
review-convergence: "2026-12-02T08:14:54.947Z"
review-iterations: 3
review-completed-at: "2026-12-02T08:14:54.947Z"
review-report: "docs/specs/reports/signed-npm-candidate-dispatch-convergence.md"
related-work-review-sha256: 58b36722dd01ee4681f7e6f330dcadbb99ae461d8db63e93415cb8cfaf440d9a
cross-model-review: "codex-cli:gpt-6.2-astra (degraded: timeout)"
single-run-completable: true
frontloaded-decisions: 3
cheap-to-change-tags: 0
contested-then-cleared: 0
---
# Publish an exact npm candidate while stable is held

Stable publishing pauses while some installed updaters can discard operator-owned Codex hooks after a failed migration. A pinned prerelease can reach an attended verifier or installation without placing an update on the ordinary stable path. The production runbook is [Exact signed npm candidates](../signed-npm-candidates.md).

## Decision points touched

| Decision | Classification | Basis | Evidence |
| --- | --- | --- | --- |
| Dispatch identity | invariant | basis: irreversible-consequence | evidence: protected canonical main, the dispatch commit and the reviewed full SHA must match. |
| Stable exclusion | invariant | basis: irreversible-consequence | evidence: stable workflow stays push-only, live tier must be held, and candidate has one dedicated tag and a prerelease version. |
| Registry admission | invariant | basis: irreversible-consequence | evidence: exact version, Sigstore policy, signed source, artifact hash and tag readback pass before smoking the downloaded package. |

## Frontloaded Decisions

1. Reuse the normal hosted native signer, existing npm publish environment and npm credential. Per Identity's signing incident decision, run the existing isolated hosted job for one exact commit. Never request or change a local keychain.
2. Check the stable hold before building and immediately before publication. Only the dedicated candidate step can publish from a manual dispatch. It receives the token only for that invocation. A candidate does not advance stable version or any other tag.
3. Require cryptographic provenance and explicit evidence for the exact signed source and tarball. Keep installation authority and first boot separate from publication.

## Maturation plan

- **test-agent-live:** Run offline workflow and provenance-policy tests covering both sides of the source, tag, artifact and trusted-workflow constraints.
- **dev-agent-live:** On the authorized protected-main dispatch, verify latest and other stable tags, the exact published integrity and provenance readback, and the normal release smoke checks.
- **fleet:** Stable updater discovery and exact-version paths must refuse the candidate until an attended installation is independently admitted.
- **graduation criterion:** The exact registry candidate and successful evidence have been read back against immutable source and digest. Studio boot uses separate host-fence proof.
- **dark-window:** Dispatch is inert until stable hold and publisher drain are verified.
- **ladder:** not applicable: release control with one fixed prerelease tag and exact per-run scope.

## Related work

```related-work-json
{
  "observedAt": "2026-12-02T08:09:30Z",
  "paths": [".github/workflows/publish.yml", "scripts/publish-npm-release.sh", "scripts/development-release.mjs"],
  "keywords": ["npm provenance", "candidate dispatch", "stable publish hold"],
  "mergedLookbackHours": 72,
  "sources": {
    "open-projects": {"coverage": "checked", "locator": "evidence:projects-api", "evidence": "Reused rollout cross-team ownership and named Throughput and Stewardship counterparts from Engine's rollout project.", "matches": [{"ref": "Machine Stewardship", "decision": "reuse", "reason": "Attended machine transition remains independently owned and reviewed."}], "matchCount": 1},
    "open-specs": {"coverage": "checked", "locator": "repo:docs/specs", "evidence": "Searched npm publisher and provenance specs.", "matches": [{"ref": "local-release", "decision": "reuse", "reason": "Preserve existing stable policy and release checks."}], "matchCount": 1},
    "open-prs": {"coverage": "partial", "locator": "https://github.com/JKHeadley/instar/pulls", "evidence": "Targeted GitHub search for npm provenance or candidate dispatch, plus exact rollout PR.", "matches": [{"ref": "#4205", "decision": "reuse", "reason": "Operational stable hold is a prerequisite to a dispatch."}], "matchCount": 1, "limit": "Term-based API query and the known rollout links."},
    "recently-merged-prs": {"coverage": "checked", "locator": "repo:.github/workflows/publish.yml", "evidence": "Reviewed 72-hour history of the publish workflow and npm publisher entry points.", "matches": [{"ref": "#3828", "decision": "reuse", "reason": "Existing npm publisher hold diagnostic remains unchanged."}], "matchCount": 1},
    "project-registry": {"coverage": "partial", "locator": "evidence:project-map-api", "evidence": "Applied registered Engine and Throughput ownership to the release workflow.", "matches": [], "matchCount": 0, "limit": "Compact endpoint returned non-JSON in this session."}
  }
}
```

## Verification

Check offline controls, then run the authorized hosted signer, the candidate publish job, and readback. Readback must cryptographically verify the signed statement, exact registry version and digest, stable tags, and smoke result. Use existing guarded merge and dispatch controls. No stable update or live machine activation follows from a passing static test.

## Rollback

Avoid rerunning publication after an ambiguous successful registry write. Verify the exact same version and digest first. While containment remains open, retain the stable hold and leave the candidate unavailable for admission until the discrepancy is resolved.
