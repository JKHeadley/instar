---
title: Check project decisions on deployment
slug: deployment-coherence
author: Identity
approved: true
approved-by: "Identity for private testing after reading the five-round report. Independent reviewers confirmed refusal ordering. Live qualification remains pending."
parent-principle: "Verify the State, Not Its Symbol"
eli16-overview: deployment-coherence.eli16.md
review-convergence: "2026-12-21T13:23:15.245Z"
review-iterations: 5
review-completed-at: "2026-12-21T13:23:15.245Z"
review-report: "docs/specs/reports/deployment-coherence-convergence.md"
related-work-review-sha256: e1aab533366131e22571125efef03623b2811c61d2d493b8f34701bd16fc0eab
cross-model-review: "codex-cli:gpt-6.1-sol"
single-run-completable: true
frontloaded-decisions: 4
cheap-to-change-tags: 0
contested-then-cleared: 0
---
# Check project decisions on deployment

## Problem statement
Agents need a reliable project check before a deployment, push or package publication. A call to a configured agent must receive a readable decision for the command to continue. Setup and update must install the same behavior.

## Proposed design
Keep the current seven command triggers and action mapping. Apply the existing command classifier to text matches. Only a definite data verdict removes a match. Missing or failed classification retains the check. Put the shared shell fragment in both installation paths and the setup template. Embed the Node request code in the shared fragment so plain initialization works without a separate installation. Use an explicit agent home first, then the installation containing the hook, then the standalone template’s project. An unmanaged clone can track the hook while excluding local configuration. Only a missing configuration path with no agent home produces a visible unchecked warning. A managed missing configuration, unreadable file, broken link, malformed configuration or absent credential stops the action. A worktree cannot silently lose the check. Project builds are never loaded.

Local hard blocks on risky pushes run first. The deployment check stops a refused request immediately, before a slow description or merge lookup, and before either success path. A project refusal, or a check that failed for another reason than silence, stops both ordinary completion and level two self-verification. When only the local server is silent, the command goes on with a notice and a record (see decision 5). Ambiguous mentions can still trigger the check. The check sends action and topic only. It cannot prove the actual remote destination. It runs before the pull request description lookup. Other checks can still consume the outer deadline.

## Decision points touched
| Decision | Classification | Basis | Evidence |
| --- | --- | --- | --- |
| Apply the check | invariant | basis: enumerable-domain | evidence: existing deployment command list |
| Interpret the server answer | invariant | basis: enumerable-domain | evidence: ScopeVerifier returns proceed, warn or block |
| Recover from temporary failure | invariant | basis: external-constraint | evidence: installed Codex shell hook has a five second limit |
| Deliver a warning | invariant | basis: external-constraint | evidence: PreToolUse reads one structured response |

## Frontloaded Decisions
1. The helper reads the project configuration and sends the action and optional numeric topic to the local coherence endpoint. Use direct IPv4 loopback, the configured port or the existing default 4040, and no redirects or proxy. A session token takes precedence over a plain configuration token and then the private secret reader. Never promote a deliberately empty or memory-scoped session. Use a header only. No raw response, token or request content goes into diagnostics.
2. Allow a single retry after 150 ms for connection refusal or reset. A 401 or 403 on a held credential allows one current credential read from the local store through its private pipe, then one request only if the token changed. Never chain retries. Allow 3200 ms total for helper work with at most 3000 ms for a vault call. The slowest response in a sample of 60 was 2170 ms. A 600 ms attempt failed three samples. The limit is a tradeoff that allows the measured delays while reserving time for other rules. A short delay gives a listener time to return after an immediate connection failure. Two attempts cap work during restarts. A timeout consumes the budget and gets no retry. A slow combination of recovery and request can exhaust it and require a new user attempt. Reserve the balance of the five seconds for startup and other checks. This helper budget does not guarantee completion of the entire shell hook under load. Test delayed responses and failed reads separately.
3. Require HTTP 200 and a parsed recommendation consistent with its boolean result. Proceed requires true. A warning with false adds fixed project verification context to the agent, without approving any other check. An explicit block stops the command. A malformed response, body over 65536 UTF-16 code units, missing answer or other status stops it with retry guidance. The response limit and the 8192 byte private pipe limit bound memory. Both are chosen limits and can refuse unusually large valid inputs. Never use a partial response. Emit a warning only after later checks permit it, in one JSON object with any existing self-verification requirement.
4. The proof is an observed request at a disposable local server and the installed guard's exit and output. A successful connection alone says nothing about the decision. Test the same paths with a refused request, a stale token, malformed content, a busy server and no server. No actual publication, real credentials or live agent actions are part of this rehearsal. A rollback restores both the previous package and its matching installed hook. The hook contains its request code. Older checks cannot establish protection after rollback.

5. Silence is no refusal. When nobody listens at the server's port on both attempts, or no answer comes within the time budget, nothing was said against this command. It goes on, the agent is told that the check did not run and that it must verify the project and destination, and the form is recorded without the command. This gives no new right: every other check still runs. It holds only for a session that was not refused. If the server refused a key and the fresh key then gets no answer, the refusal stands. A session without its own right, unreadable settings, a dropped connection, an incomplete or malformed answer and any status other than 200 still stop the command.

## Verification
Run all three script variants in disposable homes. Check the request header, topic and action and ensure refusal output contains no secret. Keep unrelated safety rules in force. Verify setup and migration against the same helper and run the authenticated coherence route and lifecycle suites. Test a worktree without a local agent, plain initialization without a shadow package, a clone with an ignored configuration, stalled credential store, timeout and incomplete or oversized reply.

## Maturation plan
- **test-agent-live:** Verify isolated local requests and decision handling on fresh and migrated fixtures.
- **dev-agent-live:** Require installed package and hook parity and observe a warning and denial through the actual engine with harmless input on a disposable agent before claiming end-to-end protection.
- **fleet:** Each machine updates its own package and hooks together. A running older copy does not establish protection.
- **graduation criterion:** The reviewed code, isolated tests and normal verification must pass before rollout.
- **dark-window:** Keep the existing manual project check until the matching package and hook are verified. A manual check supplies no graduation evidence.
- **ladder:** not applicable: correction to an existing check with no new switch.

## Open questions
*(none)*

## Related work
```related-work-json
{
  "observedAt": "2026-12-21T11:24:45Z",
  "paths": [
    "src/core/PostUpdateMigrator.ts",
    "src/commands/init.ts",
    "src/templates/hooks/dangerous-command-guard.sh"
  ],
  "keywords": [
    "deployment coherence",
    "command guard"
  ],
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "evidence": "Active project digest scope search",
      "locator": "evidence:deployment-coherence-open-projects",
      "limit": "Available local snapshots and scoped claim search only.",
      "matches": [],
      "matchCount": 0
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "SPEC scope search",
      "locator": "evidence:deployment-coherence-open-specs",
      "limit": "Available local snapshots and scoped claim search only.",
      "matches": [
        {
          "ref": "docs/specs/codex-full-parity-fixes.eli16.md",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "docs/specs/dangerous-command-guard-fail-closed.eli16.md",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "docs/specs/dangerous-command-guard-fail-closed.md",
          "decision": "extend",
          "reason": "Keep the command input and refusal rules intact."
        },
        {
          "ref": "docs/specs/guard-database-rules.eli16.md",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "docs/specs/guard-flags-between.md",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "docs/specs/one-decision-card-migrator-wording.md",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        }
      ],
      "matchCount": 6
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "OPEN scope search",
      "locator": "evidence:deployment-coherence-open-prs",
      "limit": "Available local snapshots and scoped claim search only.",
      "matches": [
        {
          "ref": "#4899",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4892",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4394",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4349",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4249",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4212",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4210",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4160",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4138",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4136",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4110",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4068",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4022",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#3976",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#3918",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#3908",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#3796",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#3783",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        }
      ],
      "matchCount": 18
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "MERGED scope search",
      "locator": "evidence:deployment-coherence-recently-merged-prs",
      "limit": "Available local snapshots and scoped claim search only.",
      "matches": [
        {
          "ref": "#4878",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        },
        {
          "ref": "#4840",
          "decision": "set-aside",
          "reason": "Separate behavior. Preserve any shared writer changes and verify the merged tree."
        }
      ],
      "matchCount": 2
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "Registered projects scope search",
      "locator": "evidence:deployment-coherence-project-registry",
      "limit": "Available local snapshots and scoped claim search only.",
      "matches": [],
      "matchCount": 0
    }
  }
}
```
