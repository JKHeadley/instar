---
approved: true
approved-by: "Chief of Staff, abb9ceac-3875-43fd-a522-67c5c003994b, exact body digest 5a572808"
title: Report eligibility for merged worktree release
parent-principle: "Signal vs. Authority"
parent-principle-fit: "The report is a deterministic signal with no authority: it prints would-release or hold per checkout and removes, archives and changes nothing. The spec states a report is an advisory snapshot, not permission to remove; any removal authority is reserved for a separately designed and approved removal spec (see the Removal prerequisite below)."
review-convergence: "2026-12-06T13:22:18.578Z"
review-iterations: 9
review-completed-at: "2026-12-06T13:22:18.578Z"
review-report: "docs/specs/reports/merged-worktree-release-convergence.md"
related-work-review-sha256: 5a572808002ece0329d179c1555015fc40134b3659033600f39223ba07fe87cb
cross-model-review: "codex-cli:gpt-6.2-astra"
cross-model-review-reason: "Earlier design rounds only. Chief decision abb9ceac carries the prior disposition for the metadata-only round 9 delta."
---

# Report eligibility for merged worktree release

The first build is an offline report. Read one JSON snapshot assembled by the stewardship evidence collector and print one verdict and all hold reasons per checkout. Accept an explicit evaluation time for replay. The reporter does not fetch, start a scheduler, alter legacy reaper custody, create archives, modify Git or remove paths.

Report “would release” only where the snapshot attests all of the following for the same checkout generation and exact HEAD: registered path, trusted merged PR evidence, at least 24 hours since merge and at least 24 hours of verified idle time, clean status including untracked and hidden tracked edits, and no lock, owner hold, live use, dependency or nested checkout. Missing, stale or mismatched evidence produces a hold. An archive-needed flag is informational and never asserts an archive exists. A report is an advisory snapshot, not permission to remove.

Use the observed 24-hour policy for automatic reports; this has no effect on separately authorized manual disposition. Checkout-specific evidence is host-qualified and must not be used to authorize work on another host.

## Related work

```related-work-json
{
  "observedAt": "2026-12-06T08:38:00Z",
  "paths": [
    "scripts/report-merged-worktrees.mjs",
    "docs/specs/merged-worktree-release.md"
  ],
  "keywords": [
    "merged-worktree",
    "worktree-release",
    "worktree-reaper",
    "worktree",
    "reaper",
    "reclaim"
  ],
  "semanticScope": "Deciding when a merged, idle agent worktree could be released, and reporting that offline without removing anything.",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "Studio project list (32 projects) searched for worktree and stewardship work.",
      "locator": "evidence:studio-get-projects-2026-12-06T08:40Z",
      "matches": [
        {
          "ref": "machine-stewardship",
          "decision": "extend",
          "reason": "Owner of this work; the report is the first slice of its merged-worktree cleanup."
        },
        {
          "ref": "disk-space-all-machines",
          "decision": "set-aside",
          "reason": "Archived; folded into Machine Stewardship on 2026-12-03 by Chief of Staff decision. Disk custody sits with Disk Steward (Machine Stewardship 618d18f7). Neither decides release eligibility, and the report writes nothing to disk."
        }
      ],
      "matchCount": 2
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "instar dev:claim-check over the two paths with keywords merged-worktree, worktree-release and worktree-reaper (8 specs).",
      "locator": "repo:docs/specs",
      "limit": "A broad worktree keyword returned 144 specs; only the narrow-keyword matches are dispositioned individually.",
      "matches": [
        {
          "ref": "repo:docs/specs/agent-worktree-reaper.md",
          "decision": "set-aside",
          "reason": "The existing reaper keeps sole removal custody; the report neither reads nor changes it."
        },
        {
          "ref": "repo:docs/specs/worktree-reaper-squash-merge-blindness.md",
          "decision": "reuse",
          "reason": "Its lesson that git ancestry misses squash merges is why the report requires collector-attested trustedMergedPr instead of branch ancestry."
        },
        {
          "ref": "repo:docs/specs/worktree-reaper-untracked-blindspot.md",
          "decision": "reuse",
          "reason": "The clean guard is attested by the collector, including untracked and hidden tracked edits, as that spec distinguishes."
        },
        {
          "ref": "repo:docs/specs/reaper-generated-files-regenerable.md",
          "decision": "set-aside",
          "reason": "The separate removal design covers archive and generated-file handling. This report only describes eligibility."
        },
        {
          "ref": "repo:docs/specs/worktree-reaper-repo-wiring.md",
          "decision": "set-aside",
          "reason": "Concerns which repository the live reaper enumerates; the report reads an explicit snapshot instead."
        },
        {
          "ref": "repo:docs/specs/no-data-loss-on-machine-death.md",
          "decision": "set-aside",
          "reason": "Data-preservation policy; the report deletes nothing."
        },
        {
          "ref": "repo:docs/specs/worktree-spotlight-exclusion.md",
          "decision": "set-aside",
          "reason": "Operating-system indexing hygiene; unrelated to eligibility."
        }
      ],
      "matchCount": 7
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "Open PRs searched for worktree, reaper and reclaim (15 results, rescanned on the final spec); three concern worktree release or reclaim. The rest, including #3791, match only through unrelated or inherited files.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Apr+is%3Aopen+reaper",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3452",
          "decision": "set-aside",
          "reason": "It adds a second read-only measure of what is safely reclaimable and its own merged-into-main rule. The report does not share code with it, so nothing conflicts now, but the two rule sets must be reconciled before any removal; Machine Stewardship owns that precondition in the separate removal design."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3493",
          "decision": "set-aside",
          "reason": "Changes the live reaper reclaim rules for rebuildable node_modules installs, with removal off. The separate removal design covers those rules. The report only reads a noDependencies attestation."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3837",
          "decision": "set-aside",
          "reason": "Shares dependency sets when a checkout is created; the report only consumes a noDependencies attestation."
        }
      ],
      "matchCount": 3
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "Merged PRs since 2026-11-29 searched for worktree, reaper and reclaim, plus a direct check of #4075 found by the reviewer.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Apr+is%3Amerged+worktree+merged%3A%3E%3D2026-11-29",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4075",
          "decision": "set-aside",
          "reason": "Test-only fix to the live reaper tests (duplicate cwdRoots key); the report does not touch the reaper."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4126",
          "decision": "set-aside",
          "reason": "Keyword hit only: clone carve-out for feedback execution."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4121",
          "decision": "set-aside",
          "reason": "Keyword hit only: Windows Chrome file selection."
        }
      ],
      "matchCount": 3,
      "limit": "GitHub text search did not return #4075 though it is in the window; other misses of that kind are possible."
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "Studio initiative registry (2727 entries) searched for worktree.",
      "locator": "evidence:studio-get-initiatives-2026-12-06T08:40Z",
      "matches": [
        {
          "ref": "merged-worktree-release",
          "decision": "reuse",
          "reason": "This spec's own registry record."
        },
        {
          "ref": "reaper-removal-out-of-process",
          "decision": "set-aside",
          "reason": "Removal cadence for the live reaper; the report removes nothing."
        },
        {
          "ref": "source-tree-guard-reaper-readtier",
          "decision": "set-aside",
          "reason": "Guard for live reaper removal; not on the report path."
        }
      ],
      "matchCount": 3
    }
  }
}
```

## Removal prerequisite

Machine Stewardship must reconcile the report's eligibility rules with the merged-into-main and reclaim measurement rules in PR #3452 and the rebuildable-install rules in PR #3493 before any removal. The separate design is preserved in Git blob `dfc0921b824ceab3f925e94dd4a8e8c682375a79`. It requires separate design convergence and opt-in for archive creation, removal, or legacy custody changes.

## Decision points touched

- Report eligibility — invariant; basis: enumerable-domain; evidence: this report only reflects the explicit predicates of the owner-directed merged checkout policy, and ambiguity is a hold.
- Read-only scope — invariant; basis: irreversible-consequence; evidence: an advisory verdict must not authorize deletion or change checkout custody.

## Multi-machine posture

The report reads an explicit host-qualified snapshot and can run anywhere. It preserves the evidence host and does not offer a fleet-wide view or transfer authority.

## Open questions

*(none)*

## Verification

Run the normal command against eligible, recent, stale, mismatched and missing evidence. Verify the input remains byte-identical and output has no deletion or archive effects.

## Maturation plan

- **test-agent-live:** replay controlled positive and negative snapshots through the CLI.
- **dev-agent-live:** replay a Studio audit snapshot and compare its holds against source evidence.
- **fleet:** ship as a manually invoked report command, with no scheduler or mutation capability.
- **graduation criterion:** controlled verdicts match their fixtures and the Studio replay identifies unknown inputs as holds.
- **dark-window:** no runtime enablement. Report verification precedes shipment.
- **ladder:** not applicable: manually run report with no feature switch, runtime hook, scheduler or write path

## Running the report

Run `node scripts/report-merged-worktrees.mjs SNAPSHOT.json [ISO_TIME]`. `ISO_TIME` is a full UTC timestamp such as `2026-12-06T08:00:00Z`, optionally with exactly three millisecond digits; a bare date, an offset, epoch digits or a date that does not exist is refused with exit code 1 and no report. Without it the report uses the current time. The snapshot has a `host` string and `worktrees` array. Each row carries a unique `path`, full lowercase `head` SHA, and `generation` identity. Its optional `evidence` repeats the head and generation, supplies `observedAt`, `validUntil`, `mergedAt` and `verifiedIdleMs` in milliseconds, and explicitly asserts `trustedMergedPr` and the seven guards named in the command. The supplying collector owns those attestations. A legacy audit that lacks them can still be replayed and produces hold reasons. Use a fresh trusted snapshot when interpreting a positive verdict.
