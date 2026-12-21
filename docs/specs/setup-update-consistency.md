---
title: Improve consistency across setup and updates
slug: setup-update-consistency
author: Identity
approved: true
approved-by: "Identity after six design rounds and review of the corrected declarations. Release qualification remains pending."
eli16-overview: ../../upgrades/side-effects/setup-update-consistency.eli16.md
parent-principle: "Migration-Consumer Completeness"
review-convergence: "2026-12-21T05:13:37.805Z"
review-iterations: 6
review-completed-at: "2026-12-21T05:13:37.805Z"
review-report: "docs/specs/reports/setup-update-consistency-convergence.md"
related-work-review-sha256: e9a45930b954daa2f2f9ee29e36754c372a3716d8d227926b51f7405b47b38ea
cross-model-review: "codex-cli:gpt-6.1-sol"
single-run-completable: true
frontloaded-decisions: 4
cheap-to-change-tags: 0
contested-then-cleared: 0
---
# Setup and update consistency

## Problem statement
Fresh and updated installations should apply the same input coordination and job selection rules. The package and installed copies have separate lifetimes. This correction changes existing helpers and their consumers. It adds no new service, rollout mechanism or settings.

## Proposed design
Use the shared installer for the packaged sync helper and the existing built-in browser script refresh. Apply the following contracts within an agent-owned installation with trusted parent directories and a single updater. Independent local edits must finish before updating. Concurrent hostile writers and untrusted installation roots are outside that contract.

## Decision points touched
| Decision | Classification | Basis | Evidence |
| --- | --- | --- | --- |
| Preserve edits | invariant | basis: irreversible-consequence | evidence: Replacing unknown edits loses operator work. |
| Interpret a job result | invariant | basis: enumerable-domain | evidence: The packaged producer has three supported classifications. |
| Permit input | invariant | basis: external-constraint | evidence: Device access requires exclusive coordination among cooperating callers. |
| Promote an installation | invariant | basis: irreversible-consequence | evidence: A real action by an unverified installation cannot be undone by restoring source. |

## Frontloaded Decisions
1. Both setup and migration create a missing sync helper when Claude Code is enabled under the shared setup rule. Filter to supported framework names including Pi, use the legacy Claude default only if none remain, and never create the helper on a Pi-only or Codex-only installation. Missing, unreadable or invalid JSON at migration is reported for repair. A null root fails configuration access. Other primitive or array roots have no framework property and use the legacy default. Within a configuration object, a missing, non-array, empty or wholly unsupported list triggers the legacy default. Migration still refreshes recognized existing copies on other installations without enabling jobs or creating a missing copy. Recognize the current package by exact bytes and the two supported earlier revisions by content digest. These are the verified fixtures from the two shipped producers. Extend this list only with a verified fixture and repeat-update tests. Unknown content may be a customization. Require a regular single-link file so replacement cannot silently separate aliases. Pass ordinary permission bits to the existing atomic writer subject to the installation mask. Surface failed replacements or stamp repairs in the update results. Check effective access and versions before promotion. Leave other content intact. Report incompatible copies and decline the affected standard invocation. Custom commands retain their own behavior. Replace only recognized shipped wording in editable skills and reconcile matching managed stamps on repeat updates. Built-in browser scripts remain package-owned and always refresh.
2. Keep job admission and retries separate from classification. Only the standard sync job, skill and command with matched packaged contents may provide a hint. Accept exactly clean, state or code from UTF-8 standard output, excluding diagnostics on standard error, of a zero-exit invocation of the checked bytes with at most one terminal newline. Ignore all other output for selection and prompt construction. Keep the hint local to that start. Existing execution timeout, output buffer and retry bounds apply. Execution errors supply no hint. Each gate attempt requires the exact standard slug, skill name, execution type and gate command. Editable skill prose grants no privileges. Read the helper once, compare its UTF-8 text with the package and pass that same matched string to Bash as command text with the original filename as argument zero. Do not reopen the pathname for managed execution. Test replacement between comparison and execution through the scheduler. Only an admitted successful start may consume a hint. Missing or unreadable helpers, recognized incompatible legacy copies, timeout and execution failures skip spawn after the existing retry policy. Cancellation skips spawn. Compatible custom gates run by path without classification. A successful gate with unrecognized output permits ordinary scheduling without a hint. A failed or cancelled start cannot carry a hint to another start. For the default haiku value, including an explicit selection of the same value, state selects sonnet and code selects opus. Clean or absent leaves the model unchanged. Preserve all other configured models.
3. Use the shared device coordination resource across cooperating accounts on that host. Require a regular single-link object, preserve existing mode, and verify the opened identity against the named object after exclusive acquisition. Use nonblocking exclusive flock on a non-inheritable Python descriptor. Keep it open in the coordinating process through the last event. No input subprocess exists. Normal completion, refusal and cancellation stop posting before process teardown closes the descriptor. Forced termination leaves no sender running. Already queued operating system events cannot be recalled. Decline before sending on failed setup, verification or contention timeout. Retain the existing wait budget and polling cadence. The existing 30-second budget bounds delay and returns a retryable busy refusal on expiry. The existing fixed 200 ms cadence trades responsiveness against repeated calls. Preserve these compatibility values and check concurrent callers and retry behavior without promising fairness. Each new caller, including an explicit retry, gets its own wait budget. There is no internal retry after refusal. In the isolated rehearsal run concurrent callers at expected host capacity with a long holder, cancellation and repeated attempts. Measure total delay including retries and starvation. Require no overlap, refusal at the existing deadline subject to scheduling delay, and successful uncontended reacquisition after exit. Rehearse a holder and two simultaneous waiters across accounts, then repeat at the measured peak caller count for the target if larger. Hold for 1 second and then 31 seconds to exercise both sides of the budget. Permit one explicit retry per refused waiter after release. Record latency from first attempt through final outcome for every caller. Reject overlap, missing outcomes, any refusal when uncontended, or a caller still unserved after the post-release retry with short operations. Hold promotion on unexplained delay or starvation. These are test cases, not new runtime caps. All real callers use the same fixed host path independent of account and environment. Exclusive creation selects one owner. The creator sets read and write for all accounts through its open descriptor after creation, independent of the permission mask. A simultaneous opener uses the existing object or declines if permissions are not ready. Existing access restrictions cause refusal if the caller cannot open it. Reject aliases because they can outlive a replacement. The coordinating process itself posts all input events. Its child processes inspect or activate windows and never post input. Cancellation or exit ends posting and releases the hold. This protocol assumes cooperating callers keep the resource stable during use. The host resource assumes the standard system temporary directory with sticky directory protections and cooperating accounts. It cannot prevent deliberate disruption. Use the production constant in the packaged input helper as the authoritative path for verification.
4. Treat recovery as a release qualification condition. Startup can record a version after warnings. A same-version restart does not guarantee a retry. Explicitly rerun migration on a stopped, isolated copy and compare the result with the expected package and preserved settings. A source revert cannot restore installed files. Restore only a verified compatible snapshot of package, files and settings together. Otherwise repair forward or keep the target out of service. The change supplies neither automatic rollback nor a global maintenance lock.

## Multi-machine posture
Apply one policy across machines. Verify installed copies independently. Physical device access coordinates on its host.
machine-local-justification: hardware-bound-resource

## Verification
Exercise actual setup, migration, helper and scheduler paths in disposable installations. Compare managed contents, stamps, modes and preserved edits. Check contention, refused access, process exit and subsequent success with a substitute input receiver. Observe admission, selected model and prompt on valid, invalid, custom, cancelled, retried and overlapping starts. Check isolation of subsequent jobs and the behavior of overlapping changes on the actual combined admission revision. The seven-day discovery window is a search aid only. Interrupt between package and file updates. Restart with queued work in isolation, prove no real effects are possible, verify the expected warning behavior, rehearse explicit repair and snapshot recovery, then repeat and compare. Neither a version marker nor a success message establishes readiness.

## Maturation plan
- **test-agent-live:** Run the rehearsal in a disposable agent without live credentials, devices or remote destinations. Use simulated endpoints. Before wider deployment require a separately authorized controlled test on a dedicated device and a development agent, including real scheduler admission and observation of the receiver. No production account is a test target. Keep the source installation untouched.
- **dev-agent-live:** Require the same detached rehearsal for a development copy. No live deployment is authorized here.
- **fleet:** Use the ordinary release lane and its capacity limits. Each steward must supply independent evidence for its target. Never infer readiness from another host.
- **graduation criterion:** Require independent review, passing shared tests, verified contents, correct decisions, prior enablement preserved and a successful recovery rehearsal. If the deployment system cannot enforce isolation across restart, withhold promotion.
- **dark-window:** The change owner must withhold the admission request in the ordinary review queue until the independent reviewer verifies both the isolated test receipt and the recovery rehearsal record for the exact release candidate. Record revision, tree, package and installed digests, environment, pre and post settings, named outcomes and reviewer identity. Reject stale, partial or missing records, including after interruption. This is a procedural release requirement. No automatic evidence gate in the updater or queue is assumed. A disposable working directory with no supervisor registration, substitute device and simulated remote is the isolation boundary. Verify these conditions before and after restart, including a queued standard job with an incompatible helper. Only the designated release steward can advance the target after verifying those results against its exact revision. No in-product deployment interlock is claimed. On interruption or failure the reviewer records a refusal and informs the release steward immediately. Revalidate from scratch on the next attempt. No automatic resume on elapsed time.
- **ladder:** not applicable: existing behavior correction, no new flag

## Open questions
*(none)*

## Related work
```related-work-json
{
  "observedAt": "2026-12-21T04:45:20Z",
  "paths": [
    "src/scheduler/JobScheduler.ts",
    "src/core/PostUpdateMigrator.ts"
  ],
  "keywords": [
    "setup consistency",
    "input coordination",
    "git-sync gate"
  ],
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "evidence": "Active project digest",
      "locator": "evidence:setup-consistency-open-projects",
      "limit": "Scoped to available snapshots and matching terms or files.",
      "matches": [],
      "matchCount": 0
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "Specification titles and helper references",
      "locator": "evidence:setup-consistency-open-specs",
      "limit": "Scoped to available snapshots and matching terms or files.",
      "matches": [
        {
          "ref": "repo:docs/specs/safe-git-read-surface-hardening.md",
          "decision": "reuse",
          "reason": "Retain the existing read surface."
        },
        {
          "ref": "repo:docs/specs/reports/install-claude-gating-convergence.md",
          "decision": "set-aside",
          "reason": "Historical installation review."
        }
      ],
      "matchCount": 2
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "Open changes sharing implementation paths",
      "locator": "evidence:setup-consistency-open-prs",
      "limit": "Scoped to available snapshots and matching terms or files.",
      "matches": [
        {
          "ref": "repo:pull/4875",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4865",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4834",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4394",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4349",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4249",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4212",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4210",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4160",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4138",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4136",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4110",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4068",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4022",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/3976",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/3918",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/3908",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/3851",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/3849",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/3845",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        }
      ],
      "matchCount": 20
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "Recent changes sharing implementation paths",
      "locator": "evidence:setup-consistency-recently-merged-prs",
      "limit": "Scoped to available snapshots and matching terms or files.",
      "matches": [
        {
          "ref": "repo:pull/4879",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4878",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        },
        {
          "ref": "repo:pull/4840",
          "decision": "set-aside",
          "reason": "Shared file only. Keep the separate change intact and verify the combined tree."
        }
      ],
      "matchCount": 3
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "Registered projects",
      "locator": "evidence:setup-consistency-project-registry",
      "limit": "Scoped to available snapshots and matching terms or files.",
      "matches": [],
      "matchCount": 0
    }
  }
}
```
