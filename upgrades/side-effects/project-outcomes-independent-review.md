# Independent review of the project outcomes audit

The approved registry wording and its audit are inherited verbatim from #4336 at `1d09975de8c5095d7eb0a7eafd6a1167468708cc`. This replacement adds review evidence for the existing verifier. It adds no runtime code, user-visible surface, configuration, data migration, external call, or new authority. The existing verifier retains responsibility for deciding whether the independent evidence is current and complete. To abandon the change, leave the replacement unmerged. The previous pull requests stay open until the replacement lands.

**Change class:** no-behaviour-change — records the charter outcome rule, family audit and independent review without editing executable code or installed behavior.

## ELI16

The proposal says project reviews must check the outcome that matters. If the outcome is off target or the evidence is too old to tell, the status must say so. The update also brings the audit record up to date, and this attachment gives the verifier an independent check of that audit.

## Second-pass review

**Reviewer:** Design Standards (echo-design-standards)

**Disposition:** Concurred after independent first and second passes. The review covers the sole flagged audit JSON and the four linked files, including the registry and ledger. The reviewer checked both rehearsal bases and used negative controls for broken digest links and a lowered floor. The report below is retained verbatim.

**Report SHA-256:** `4fbd842d19a5378fe79f927ce6e8d288b56f97062d86d3b0966367b2c67b2a88`

# Independent review of the #4336 Substrate audit

The Design Standards session reviewed the frozen head at the request of Constitutional Alignment, received at 22:25:21 Pacific on December 5, 2026. The reviewer did not author the audit. The scope is the change, its evidence and coverage floor, and its behavior when applied to the two requested bases.

| Input | Revision |
| --- | --- |
| Frozen #4336 head | `1d09975de8c5095d7eb0a7eafd6a1167468708cc` |
| PR base used for the frozen diff | `5675aa1cd72e3ae1b84eb731ee996d1996055ccd` |
| Projected tail | `141af292cbdfeb82dcc8e220bdaa8b395cfb56b1` |
| Main observed from the remote during review | `c8cc0e37d27bb3d3ad02d1b91afaba75941e25bc` |

## coveredFiles

- `docs/audits/project-outcomes-substrate-family-audit-2026-12-05.json` (sole pipeline-flagged path)
- `docs/specs/reports/project-outcomes-substrate-family-audit-2026-12-05.md`
- `docs/standards-registry-area-audits.json`
- `docs/STANDARDS-REGISTRY.md`
- `docs/proposals/amendment-verify-the-state-project-outcomes.md`

## First pass

| Path | Finding |
| --- | --- |
| Audit evidence JSON, lines 1–19 | Schema 1. The reviewer, timestamp, finding disposition, exact report path and digest, and sole accepted family match the intended scoped refresh. The report SHA-256 recomputes to `15e2a26a68a09ecc41c7ee2d10798b9c7d5cca2effca2b766fa7e0b28b653c55`. |
| Registry audit ledger, lines 54–62 | The audit JSON SHA-256 recomputes to `05c0e2193eb243b2be45cabb33b58fc5dc5ec8c58459acb3d3b7621f1eb62b5b`. The timestamp and family digest `d01c257ef8da07d6c6d9bc6e8f0d35979f5ce5644a3d20c6fc652fe1e30a6e62` match the attestation. The prior and replacement floor are both 16/26. Every other ledger field is identical. |
| Audit report, lines 3–14 | The reported projection `aebef3231cc00773e818c92df92887bdf8519e07` is the tree object of the frozen head's parent. The reported 265 family lines and 28 article headings reproduce on the protected base and candidate. The approved rule changes one line. Its parentage and enforcement references, and all other Substrate articles, are byte-identical. The examples correctly distinguish on-target, off-target, and unknown outcomes. |
| Registry, line 450 | The amendment names the outcome, authoritative source, and target. It requires a current reading for the relevant subject and period, and states what to report when the target is missed or the evidence is unavailable. The earlier least-harmful default remains in the article. |
| Rationale, lines 3–13 | The proposed rule is the exact appended registry text. The charter advisory and one-time review are presented as implementation ideas. Both registry and proposal blobs match the original approved #4333 head `c2f4ac647bca0f3657e778894f984a5e95af0403`. |

No blocking findings. GitHub records owner approval on the original head in review 6208232041 and on the exact replacement head in review 6208807461. The audit evidence JSON binds the report bytes and family digest. Its schema validates the declared reviewer and disposition as fields. The review here independently checked the report's substantive claims.

## Second pass

Git's three-way merges were clean on both requested bases. The projected tail produced tree `40ad095998c8208bf311cbe38702ec54d3804075`, and main produced tree `5b4fd7a4b3a20664cdb119e6cbb97ac547820feb`. In both, all five reviewed blobs are identical to the frozen head. Both bases carry the same prior registry and audit ledger blobs as the PR base. An independent byte comparison also verified the exact proposal suffix, both digest links, and complete equality of the rest of the ledger. Hierarchy generation, insertion placement, tree parentage and duplicate-definition checks passed on the frozen archive.

The unmodified Standards Coverage CLI passed on the frozen head and both local merge trees, with six of six family audits current, the direction guard passing, and Substrate's recomputed digest matching the ledger. The checks used the actual GitHub approval for the frozen head and the ledger, registry, and approver key from each requested base. The CLI independently derived its enforcement measurement basis from the merge base with canonical main. The projected-tail run used `40e6f720d131f8a9280987953e47273c5dc1c3c6` for that measurement. The main run used `c8cc0e37d27bb3d3ad02d1b91afaba75941e25bc`. The 16/26 figure is the preserved reference-resolution ledger floor. The separate proof-backed enforcement measurement reported 0/28 for Substrate in all three runs. These runs establish audit freshness and floor continuity for this change.

Temporary negative controls independently changed the report bytes, changed the audit JSON bytes, and lowered the ledger floor to 15/26. The validator specifically reported the report digest mismatch, the audit artifact digest mismatch, and the protected-ledger floor decrease, respectively. The inputs were restored before the positive checks. The diff-scoped placement check also passed for each tree.

**Second-pass disposition: concur.** No new findings. The exact frozen audit JSON and its linked evidence are suitable for the replacement rehearsal on the two reviewed bases. This is a scoped independent review. Pipeline and landing authorization retain their usual requirements.
