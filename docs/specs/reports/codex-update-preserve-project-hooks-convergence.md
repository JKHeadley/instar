# Convergence Report — Preserve Codex project hooks during update

related-work-review-sha256: ca4ad312fdac4818f5f7bfd6dc81fb714fd97ad211bfb77ee5425cdb45c2edec

## Cross-model review

Codex CLI GPT-6.2 Astra completed three independent passes. Its final pass on the verification-only delta timed out. The six internal review perspectives independently approved that exact delta.

## ELI10 Overview

The updater used to replace the project’s Codex hook registrations as it refreshed Instar’s own scripts. A mixed group could lose its custom commands. The candidate keeps the operator’s registration and trust state and updates only the built-in scripts.

## Iteration summary

| Round | Review | Findings and disposition |
| --- | --- | --- |
| 1 | Six internal perspectives and independent Codex Astra | Clarified registered-but-unarmed installations, preserved trust, added real Codex invocation and per-phase evidence. Added a verified snapshot and restore requirement, pre-boot latency baseline and broader related-work search. |
| 2 | Independent Codex Astra | Resolved the conflicting gate for a mutating negative control. The automatic route fails independently of the attended route. Added explicit coverage or fencing for every reachable setup and reinstall path. |
| 3 | Six internal perspectives on the revised document and independent Codex Astra | Internal reviewers concurred on the route-specific rules and source-only repair. Astra’s retry returned minor issues around untrusted and disabled fixtures, recorder metrics and recovery inventory. |
| 4 | Internal delta review across all six perspectives and attempted independent Codex Astra rerun | Added separate untrusted and disabled fixtures, defined the synchronous duration denominator, and extended related-work search to restart/reinstall. All internal perspectives concurred. Astra timed out on the final delta. |

The maturation section restates the reviewed rehearsal and fleet gates without changing their behavior.

## Proportion

Tier 2 due to fleet migration and an interrupted-update path that can mutate operator-owned registrations.

## Left behind

Crash-safe selective rewriting and fresh setup trust repair are outside this release. The exact older-updater, recovery and first-boot rehearsal is a separate Studio activation condition.

## Convergence verdict

Converged for the narrow update-only code and route-specific rehearsal design. The final verification-only delta was independently approved internally. Source clearance and installation clearance remain distinct.
