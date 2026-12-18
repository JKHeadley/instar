# 🔐 Provisioning One Enrolled Machine

## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds)

The installed Codex and Claude reviewers both timed out. Neither returned an opinion. Gemini was unavailable. The independent internal reviews and the standards check below are the evidence available.

## ELI10 Overview

A computer that wants to help run tests needs one sign-in. The normal sharing button sends many sign-ins to many computers. An administrator lists which computer can receive which sign-in. The operator then requests one delivery while normal sharing stays off.

The sender checks which computer it is talking to. A reply that says the delivery arrived is different from proof that the worker can now accept tests. If the reply gets lost, the sender checks what happened before anyone can try again.

## Original vs Converged

The initial outline asked the receiving computer to keep a new receipt. The revised design keeps the old receiver and requires independent evidence of use. It requires the sender to remember unfinished deliveries even when another machine takes charge.

## Iteration Summary

Standards-Conformance Gate: ran (5 flags) across 111 standards. The parent principle fit was weak on the initial draft because the earlier design did not cover partitions or authority after a lead change.

| Iteration | Reviewers | Design findings | Changes |
|---|---|---|---|
| 1 | Decision and security, lessons and integration, standards | Four related risks | Narrowed authority to configured pairs and documented the receiver window, lead continuity and uncertainty recovery. Added attribution and search limitations. |

## Proportion

Tier 2. One review round under the owner's review limit. The change uses the existing mesh protocol and receiver.

## Full Findings Catalog

- High, security and decision completeness. An agent could cite its own words to gain permission. The final design removes all message and owner-record interpretation. Chief decision 08be4070 makes a protected local allowlist authoritative. Remote callers cannot edit the list. There is no automatic permission from an empty list.
- High, integration and scalability. SecretStore.set reads and replaces the encrypted file. A concurrent writer in another process can lose an unrelated update. The steward coordinates a quiet vault window. This is an operational limit, with no new receiver lock. A service being idle does not prove this.
- High, adversarial and failover. A successor without the journal could issue another share. Only the designated sender can consume a grant. A new lead must reconcile outstanding state first. The test plan includes failover and delayed requests.
- High, recovery and experience. Lost replies can strand an operator or trigger an unsafe retry. The design calls for tracked read-only reconciliation, one notice, and no automatic repetition. Presence alone cannot resolve attribution.
- Standards findings. The first two points address reliance on voluntary exclusion and the distinction between a competing writer and other active services. Recovery addresses closure. Search negatives carry the no-literal-match qualification. The final design removes the prior message attribution because it uses no message as authority.
- Limits contested. One entry, one destination and one dispatch follow directly from the disclosure and replay consequences. Neither an arbitrary timeout nor a fixed number of attempts establishes delivery.

## Left behind

Receiver compare-and-set and per-request receipts are outside this sender-only change. Both external opinions are unavailable. Deployment evidence and a live peer status are separate from specification approval.

## Convergence verdict

The author resolved the four design findings within the single review round directed in faea7814. The reviewed implementation in tree 932ce126 stores the sender allowlist in a machine-local file. The file grants only exact pairs under 08be4070. There is no configuration flag for the feature ladder registry. The ladder declaration records that exception with its reason. The first pass raised concrete findings. There was no second independent sign-off. The author accepts the remaining cross-process limitation for a coordinated window only. No live delivery or installation is authorized by this document.

related-work-review-sha256: 64f527fee3259aced6a9abdb390d9be5f061f08501a067c82bedbd591a109ab3
