# Convergence report: Fix classification (core, the smaller version)

## Cross-model review: codex-cli:gpt-6.2-astra

Codex reviewed in every round on the core, run from the agent home with the spec, its ELI16 and `docs/signal-vs-authority.md` as context.

## ELI16 overview

Instar's rules let a fix to something the user already sees ship straight away, while a new feature must ship switched off and climb a ladder. Nothing checked which one a change really was, so anything could be called a fix. This design makes every pull request say which it is, checks that at merge time, refuses a "fix" that changes the set of switched-off features, and lets any reviewer challenge a "fix" with a label, after which it must take the feature path. The companion `docs/specs/fix-classification.eli16.md` explains it in full.

## Size and proportion

Tier 2: it changes what the merge step refuses, so it got the full review chain. The design was cut to the core by the Chief of Staff (agent message f93bd423) after seven rounds on a larger design, and Justin chose the smaller version of that core (topic 141385, message 150741). Later decisions were delegated by Justin (message 150828, "proceed as you would recommend and don't ask me anymore").

## Iteration summary

- Round 1 (v8, the core after the Chief of Staff's scope decision at 01:18) — Standards-Conformance Gate: ran. Codex 4, security 0, integration 2, decisions 1; 7 items, all fixed in v9.
- Round 2 (v9) — Standards-Conformance Gate: ran. Security 3, integration 3, decisions 4, Codex 4; deduplicated to 10, all fixed in v10.
- Round 3 (v10) — Standards-Conformance Gate: ran. 9 blocking findings; options put to the operator; Justin chose the smaller version (no commit search; closed-PR commit reuse became a tracked limit).
- Round 4 (v11, the smaller version) — Standards-Conformance Gate: ran. Security clean; Codex 3, decisions 3, integration 1; deduplicated to 5 consistency problems in add-ons.
- Round 5 (v12, the five fixes) — Standards-Conformance Gate: ran (14 flags). All five fixes confirmed by every reviewer. Security 1, integration 1, decisions clean, Codex 2 design and 1 precision; deduplicated to 4 (read bound counted timelines not pages; cache posture wording; marker not re-read with the shipped surface; rollback way out). Ruling: a bounded sixth round.
- Round 6 (v13, the four corrections) — Standards-Conformance Gate: ran (13 flags, all dispositioned non-blocking). Security clean, decisions clean (no new design problem), integration 1 (server restart missing from the rollback way out), Codex 3 design (evaluation size undercounted; over-cap label history could never clear; old release re-posting the status unproven). All were completion clauses inside two corrections. Ruling: no seventh design round; the clauses were applied as each reviewer specified and one independent verification read confirmed all eight present and correct, with no contradiction and no false code claim (`fix-classification-v13-r6-verification.md`). Two notes from it were applied: a version-pinned reinstall step was removed because no such route exists, and the ELI16's step order now matches.

The round-by-round record, with the rulings and their sources, is `.instar/state/handoffs/reviews/spec-converge/fix-classification-status-2026-11-28.md`; every review file is in that folder.

## Left behind

Tracked as known limits on work card `wc_51ece9575ccd71d5` (Maturation Path ladder review, due 21 December): switching a feature on for everyone; fork PRs; repairing a main that cannot be evaluated; reusing the commits of a closed, challenged PR without a `Supersedes:` line. Stated limits in the spec cover the remainder (manual admin merges, the seconds between the final read and the merge, a dummy dark key, a refused rollback).

## Experience fit

Justin is asked nothing new. His only future touch is one yes or no on the internal-tool marker line inside the constitution PR he approves anyway, and the exact-line rule makes his "no" really mean no. A check that misfires on everything is recoverable by the agent alone in the normal case.

## Decision-completeness

Every decision point is classified in `## Decision points touched` and every judgment value is in Fixed limits with its basis and the cost of a wrong value. Nothing needs the operator mid-build.

## Conclusion

Converged after the sixth round and the verification read. Approved by Echo (Pipeline Strategy) under Justin's delegation; build due 11 December 2026.
