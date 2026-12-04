---
title: "Dormant Studio serving trace"
slug: dormant-studio-serving-trace
author: echo
parent-principle: "Observability — you can't tune what you can't see"
review-convergence: "2026-12-03T22:50:08.456Z"
review-iterations: 4
review-completed-at: "2026-12-03T22:50:08.456Z"
review-report: "docs/specs/reports/dormant-studio-serving-trace-convergence.md"
related-work-review-sha256: 6d2a8303a45f3f1007a8ff7a5e4349b6334862cf375732879761cfcf16c79c20
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 5
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "echo, after exact Tier 2 convergence review and Identity scope authorization; no serving or arming approval"
---

# Dormant Studio serving trace

## Problem statement

The verifier lost runs when the Studio server became unresponsive. An isolated replay measured seconds of blockage in full message-store scans and in the older synchronous delivery path. Existing outside health measurements establish when the server stopped answering. They cannot identify which instrumented operation was open at that moment.

## Proposed design

Keep the recorder off unless both exact-build digests are explicitly supplied at normal startup. Verify the loaded trace module digest, publish an owner-only boot challenge, and require an owner-only marker matching the artifact digest, PID, boot ID and an expiry at most 20 minutes ahead. A persistent exclusive claim prevents reuse of the same build after expiry, disarm, or restart. The JSONL output is created exclusively and never reopened for append by another boot. Pair start and end records within that one original file only; do not combine captures or use PID equality across files. The marker is observed before each capture and while draining.

Record fixed site, directory class, UTC, PID, boot-local sequence, outcome and elapsed time. The sequence is an invocation number unique within its boot and is repeated in its start and end, so independent asynchronous operations can finish out of order. A delivery-effect span may include intentional asynchronous waits; an open delivery span is not proof of event-loop blockage. Delivery may include character count, multiline class and the count of prepared candidates before live eligibility checks. No contents, paths, identifiers, arguments, exception strings, credentials, or environment values appear in trace records. Keep the artifact identity in the private boot control file.

Enqueue a start before invoking the existing operation. The writer may not submit a queued start before a synchronous operation stalls, even with spare buffer capacity. Disarm may discard that start; the trace cannot identify every overlapping operation. Run a serving window only if independent health, PID and verifier-custody evidence is available and the incident owner can use a partial trace to distinguish plausible paths. A live, externally visible current-operation slot would require a different write or exposure decision and is outside this best-effort recorder. An unmatched persisted start is only a candidate for open work. Cutoff, buffer drops, a partial final JSONL line, or a restart can make records absent. Ignore a truncated final line. Correlate with the independent external /health probe, listener PID and verifier custody timestamps; without aligned evidence, attribution remains unknown. Record only observations around local ingress and queue admission, the effect and its synchronous tmux calls, outbox and stats, run-log retention, and worktree reconciliation. Modern main performs the paste settle and inter-Enter waits asynchronously. Preserve the existing promise, key ordering, lease checks and original error or return. Observe completion without substituting the result or scheduling an extra delivery.

Keep up to 128 queued rows behind one bounded write. Reserve all scheduled and written UTF-8 bytes against 5 MiB. At cutoff discard pending rows, allow only an already submitted write to finish and never resume the window. A later persisted row carries the cumulative drop count. A missing record is inconclusive. Protect the filename prefix from File Viewer, aliases, editing and backups. Use the existing local log directory. Confirm actual forwarding configuration with Stewardship at the execution boundary. The trace is machine-local because it observes one serving PID on a local clock and retains diagnostic metadata under its owner. There is no proxy, replication or remote arm surface. Throughput owns release and custody. Identity approves serving and collection. After 48 hours the custodian removes the JSONL and arm/boot metadata while retaining the used claim. Before arming, match the exact listener PID, immutable launch path, full signed artifact manifest and compiled module digest. The in-process module check reads the installed file; the startup artifact label depends on independent launch attestation. The operator removes the arm marker on the first outside health timeout, PID or custody interruption, or the approved latency threshold after an off baseline.

## Decision points touched

- invariant: trace admission and cutoff; basis: external-constraint; evidence: the incident disposition permits one explicit boot-bound window up to twenty minutes and five MiB, with no rearm or automatic activation.
- invariant: private path; basis: irreversible-consequence; evidence: exported incident metadata cannot be recalled. Existing configuration-independent File Viewer and backup rules protect the private prefix, and fixed labels and fields constrain what can be written.
- invariant: observation boundary; basis: external-constraint; evidence: approved incident scope keeps delivery, verification, authorization, restart, routing and forwarding decisions unchanged and adds no route, migration, default config or automatic release action.

## Frontloaded Decisions

1. Use a dormant normal release rather than modifying the running server or importing an unsigned disposable build.
2. Bind the operator's marker to a build and boot, with one observation window and a persistent used claim.
3. Keep the observation local and payload-free, correlate against the outside watcher, and make expiry, disarm, writer fault and cap fail closed.
4. Preserve main's asynchronous delivery effect and its original promises, fences and errors.
5. Require exact serving and rollback pins, an attended idle booking, separate Identity clearance, a representative off baseline, and documented stop conditions before arming.

## Verification

On current main, run recorder isolation, real File Viewer integration and delivery seam regressions. Confirm newly added matcher coverage does not exempt a genuinely unguarded tmux writer. Request full canonical Local Verify on the published head. Mini results from the incident baseline support the record schema and lifecycle design but do not count as exact current-main evidence. The source review, signed build, restart, live readback and arm are distinct approvals. Serving readiness requires exact-main disposable startup wiring and behavior evidence (default off, explicit boot-bound arming, restart cannot rearm) plus the real launch readback. Exercise an induced synchronous stall and outside disarm in the disposable environment and document which records survived, including the possibility that the relevant start never persisted. Opening the ordinary dormant pull request and requesting verification do not by themselves make the build eligible for that serving action.

## Maturation plan

- **test-agent-live:** Exercise the exact current-main artifact under disposable startup, including loopback, armed recording, scripted stall/disarm, and restart refusal.
- **dev-agent-live:** A single attended Studio window after Identity approves the exact signed build, rollback pins and the watcher thresholds.
- **fleet:** The normal release carries dormant code. The rollout adds no automatic arm and no default config on any machine.
- **graduation criterion:** The test fixture preserves original operations and custody, fallout checks show no live session effects, and the attended experiment is useful even when its evidence is partial.
- **dark-window:** Dormant indefinitely until the separately authorized single-use incident window. The recorder does not become a fleet service.
- **ladder:** not applicable: this incident-only release uses explicit local build and boot binding with separate execution clearance rather than a fleet enable flag.

## Open questions

None.

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T22:42:18Z",
  "paths": [
    "src/monitoring/SyncCallRecorder.ts",
    "src/core/SessionManager.ts",
    "src/localVerify/LocalVerifyService.ts"
  ],
  "keywords": [
    "Studio stall",
    "serving trace",
    "tmux delivery",
    "run-log sweep"
  ],
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "evidence": "Read the incident ownership and progress handoffs; the live projects endpoint timed out.",
      "locator": "evidence:studio-stalls/repro-20261203/progress.md",
      "matches": [
        {
          "ref": "Studio stall recovery",
          "decision": "extend",
          "reason": "This is its trace-only deliverable. Throughput owns the delivery repair separately."
        }
      ],
      "matchCount": 1,
      "limit": "No complete live project listing."
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "Searched the current local docs/specs for Studio stalls, synchronous child recording, and serving tracing. Also searched monitoring and verifier work for event-loop stalls, watchdog sampling and in-flight reporting.",
      "locator": "repo:docs/specs",
      "matches": [
        {
          "ref": "CODEX-TEST-WORKER-INTERRUPTION-AND-CONTROL-PLANE-RESILIENCE-SPEC.md",
          "decision": "reuse",
          "reason": "Reuse its evidence-first and separate health observer posture; recorder scope remains distinct."
        },
        {
          "ref": "src/monitoring/SyncCallRecorder.ts",
          "decision": "reuse",
          "reason": "Keep its completed synchronous-child timing alongside the external watcher. It does not emit operation starts before the call and does not cover whole message-store scans or verifier sweeps."
        },
        {
          "ref": "src/monitoring/BootSlowCallbackAttributor.ts",
          "decision": "reuse",
          "reason": "Keep completed slow-callback observations alongside the outside health observer. This existing boot observer neither publishes a pre-invocation active slot nor identifies an interrupted operation independently."
        }
      ],
      "matchCount": 3
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "GitHub open-title/body searches for Studio trace and tmux delivery produced bounded results.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matches": [
        {
          "ref": "#4226",
          "decision": "set-aside",
          "reason": "Independent trust-record verification; no trace or authority change."
        }
      ],
      "matchCount": 1,
      "limit": "Search used two targeted queries and bounded result counts."
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "Read seven days of current-main history for the affected delivery and verifier sources.",
      "locator": "repo:src/core/SessionManager.ts",
      "matches": [
        {
          "ref": "CMT-2537 a236dd8548",
          "decision": "reuse",
          "reason": "Keep the existing asynchronous paste timing, sequencing and leases."
        },
        {
          "ref": "#4153",
          "decision": "reuse",
          "reason": "Observe the framework-aware delivery funnel and the existing direct path."
        }
      ],
      "matchCount": 2
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "Tried the local project registry; the interrupted or non-JSON response did not establish a registry disposition.",
      "locator": "evidence:studio-stalls/repro-20261203/identity-exact-build-review-packet.md",
      "matches": [],
      "matchCount": 0,
      "limit": "Live registry did not return usable JSON; incident ownership was verified from the handoff."
    }
  }
}
```
