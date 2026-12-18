---
title: "Deliver One Service Credential to One Enrolled Machine"
slug: "single-entry-provision"
author: "Echo Identity"
parent-principle: "Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions"
eli16-overview: "single-entry-provision.eli16.md"
review-convergence: "2026-12-18T18:35:29.257Z"
review-iterations: 1
review-completed-at: "2026-12-18T18:35:29.257Z"
approved: true
approved-by: "Echo Identity as author after one review round and verification of the machine-local file and ladder declaration in 932ce126. External reviewers timed out."
review-report: "docs/specs/reports/single-entry-provision-convergence.md"
related-work-review-sha256: 64f527fee3259aced6a9abdb390d9be5f061f08501a067c82bedbd591a109ab3
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "Installed Codex and Claude reviewer calls both timed out in the sole round."
single-run-completable: true
frontloaded-decisions: 4
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Deliver One Service Credential to One Enrolled Machine

## Problem statement

An enrolled worker needs the lead's service credential to accept ordinary peer calls. A fresh join generates its own random value. The installed bulk sender is disabled and would distribute other entries to other peers. Keep that control and its refusal unchanged. Add one explicitly authorized sender operation. Leave the receiving software, mesh protocol, fleet settings, pairing and admission unchanged.

## Proposed design

The sender reads `.instar/machine/single-entry-provision-allow.json` at each authority check. The file lists exact entry and recipient pairs. A missing, unreadable, invalid or empty file grants nothing. An entry in `config.json` grants nothing. Only the exact service credential name authToken is supported in this release. Reject malformed pairs, wildcards, containers, unknown entries, self, duplicates and missing authority. Never form a cross product. The permission is local to the designated sender and cannot be supplied, widened or replaced through the request, peer sync, generic configuration API, parent replacement or single-path settings writes. Keep ordinary local administrator control and existing prohibitions. Removing a pair revokes future sends. A removal cannot recall a completed delivery. No owner-record enrollment, conversation lookup, approval button or new identity is part of this change.

Provide an explicit authenticated sender operation. Require the active lead and the matching local pair. No scheduled, boot-time or automatic sends. A request selects exactly one entry and one enrolled recipient by machine ID. Reject caller-supplied addresses, keys, values and extra fields. Resolve the current key and endpoint from the active same-agent registry. Refuse missing, replaced, ambiguous, retired or foreign identities, and redirects. Recheck current local authority and the lead, recipient and key after asynchronous waits immediately before dispatch. Explain that the service credential grants access to the whole interface on services that accept it.

Bind a durable attempt to the request ID, source machine, lead generation, exact pair, current key and source revision. Serialize by target and entry. Consume once before sending. Return the recorded state on duplicate submission. Refuse a changed request under the same ID. If persistence fails, send nothing. A successor does not inherit permission or replay unfinished work. Stop on uncertain lead or journal state. When changing the designated sender, revoke the old permission and reconcile outstanding attempts before configuring the new sender.

Inside the installed service reuse existing SecretSync filtering, recipient encryption and signed mesh delivery. Provide only the approved scalar and one peer to the existing share mechanism. Never invoke the bulk sender, copy the full store, change pushEnabled, retry through another transport or introduce a standalone signer. Never include material or reusable credential digests in arguments, logs, errors, reports, receipts or temporary files.

Record the authenticated peer result. Independently verify presence through the receiving service by name only. A name that already existed cannot prove replacement. Report receipt, presence and service use separately. Activation, a restart, an ordinary authenticated peer check and worker admission are distinct operator steps. This operation performs none of them.

A lost reply or crash after consumption leaves an unknown result. Never resend automatically. Track read-only reconciliation through the existing recovery tracker with bounded backoff and one actionable notice. Keep the attempt unresolved until transport settlement and independent destination checks. Do not treat silence or presence alone as success. Further delivery requires a distinct explicit request after reconciliation.

## Receiving machine

Keep the receiver unchanged. Its synchronous SecretStore.set reads and replaces the encrypted file. A separate process that writes an older snapshot between read and rename could lose the new entry or an unrelated update. Schedule delivery with the receiving machine's steward when no other process writes that vault and keep other credential maintenance out of the window until settlement. Unrelated work can continue. This is an operational limitation. The protocol provides no cross-process lock, compare-and-set or exactly-once receiver receipt.

## Decision points touched

| Decision | Classification | Basis | Evidence |
|---|---|---|---|
| Pair authorization | invariant | basis: external-constraint | evidence: The local administrator determines exactly which pairs the sender may use. The caller cannot enlarge that set. |
| Entry and target | invariant | basis: irreversible-consequence | evidence: A second entry or recipient discloses unrelated material. |
| One dispatch | invariant | basis: irreversible-consequence | evidence: Another delivery might overwrite a newer service value after a lost reply. |
| Outcome | invariant | basis: enumerable-domain | evidence: Unsent, refused before mutation, unknown, acknowledged, independently present and usable represent different observations. |

## Acceptance

Unit tests exercise allowed and crossed pairs, malformed allow files, removal, key and lead changes, failed storage and redacted errors. Integration tests use a lead and two registered peers. Demonstrate one signed share only for the authorized target, preserved unrelated entries, no other recipient, refusal of remote allowlist edits including parent replacement and no disclosure. Cover duplicate submissions, lost responses, pre-existing names and recovery after a restart or failover. End-to-end tests use production startup, unchanged receiver, actual mesh handling, bulk disabled, independent presence and authenticated peer checks. Verify bulk refusal before and after. Document the local file, invocation, maintenance window, authority and limitations in the agent template. Update existing instructions without creating a permission file.

## Open questions

None.

## Maturation plan

- **test-agent-live:** Use synthetic entries with two controlled peers. Check denial, changed lead, competing writer, lost reply and no disclosure.
- **dev-agent-live:** Confirm the local allowlist and coordinate the receiving vault window before an authorized trial. Independently verify service use.
- **fleet:** Make the command available only on compatible lead builds. Keep the receiver and bulk setting unchanged.
- **graduation criterion:** Production startup proves one authorized delivery, preserved unrelated state and refusal on invalid authority or uncertain recovery.
- **dark-window:** Track missing deployment evidence with the provisioning owner through the next install review. Never auto-enable sending.
- **ladder:** not applicable: no config flag. The sender requires an exact entry and recipient pair in a machine-local allow file.

## Related work

```related-work-json
{
  "observedAt": "2026-12-18T18:02:41Z",
  "paths": [
    "src/core/SecretSync.ts"
  ],
  "keywords": [
    "secret sync",
    "single-entry",
    "secret provisioning"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "locator": "evidence:/work/projects",
      "evidence": "Searched /work/projects and /projects. no-literal-match. The machine setup and test-line projects own activation and capacity, outside this sender.",
      "matches": [],
      "matchCount": 0,
      "limit": "Keyword search only."
    },
    "project-registry": {
      "coverage": "partial",
      "locator": "repo:.instar/project-registry.json",
      "evidence": "no-literal-match. Registry membership is distinct from permission to share credentials.",
      "matches": [],
      "matchCount": 0,
      "limit": "Local registry only."
    },
    "open-specs": {
      "coverage": "checked",
      "locator": "repo:docs/specs",
      "evidence": "Installed claim-check returned four documents.",
      "matches": [
        {
          "ref": "repo:docs/specs/MULTI-MACHINE-SPEC.md",
          "decision": "reuse",
          "reason": "Keep existing encrypted transport and local state boundaries. Add only the sender operation."
        },
        {
          "ref": "repo:docs/specs/STATE-COHERENCE-REGISTRY.md",
          "decision": "reuse",
          "reason": "Keep existing encrypted transport and local state boundaries. Add only the sender operation."
        },
        {
          "ref": "repo:docs/specs/cross-machine-secret-sync-spec.md",
          "decision": "extend",
          "reason": "Keep existing encrypted transport and local state boundaries. Add only the sender operation."
        },
        {
          "ref": "repo:docs/specs/cross-machine-secret-sync-spec.eli16.md",
          "decision": "reuse",
          "reason": "Keep existing encrypted transport and local state boundaries. Add only the sender operation."
        }
      ],
      "matchCount": 4
    },
    "open-prs": {
      "coverage": "partial",
      "locator": "evidence:instar-dev-claim-check-open",
      "evidence": "No SecretSync path match returned.",
      "matches": [],
      "matchCount": 0,
      "limit": "Shared server files overlap unrelated changes. Search limited to the core file."
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "locator": "evidence:instar-dev-claim-check-merged",
      "evidence": "No SecretSync match returned within two days.",
      "matches": [],
      "matchCount": 0,
      "limit": "Advisory tool coverage only."
    }
  }
}
```
