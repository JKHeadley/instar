# Convergence Report — Constitutional review throughout the bug-fix pipeline

## Cross-model review: codex-cli:gpt-6.3-astra

Four frozen review rounds. Actual Codex CLI and Claude Code reviewers ran on every round with the complete canonical purpose and rule book inlined. This report records design review, not implementation evidence.

## ELI10 Overview

Small fixes previously skipped the constitution ceremony, and bug reports could give builders a ready-made solution before review. Extend the existing reviewer and all-tier trace path while keeping warnings advisory. Deliver complete governing documents and explicit evidence of which version was checked. The ordinary independent reviewer still decides whether a fix is sound.

## Original vs Converged

Review changed the design before code: run advisory preparation before independent assessment, exclude review outputs so they cannot review themselves, cache only unchanged source and checker identity, screen secrets before transmission, verify governing copies against protected-main ancestry, and test the original semantic failure class. Whole-prompt budgets replace silent slicing. The existing live bug overseer owns source freshness after inspection found no pairing daily schedule in the pool.

## Iteration Summary

| Round | Design findings | Changes | Standards-Conformance Gate |
|---|---|---|---|
| 1 | Nonzero: secrecy, provenance, recursion, prompt budgets, request lifetime, refresh ownership, semantic proof | Reworked inputs, preparation, governing context and acceptance | ran: 2 flags; parent fit |
| 2 | Nonzero: ancestry, checker identity, binary inputs; external reviewer added citation and unavailable-outcome questions | Protected-main provenance, contract identity, explicit unsupported input, citation signals and recorded outcome classes | ran: 1 flag; parent weak |
| 3 | Internal: 0 after repairs; Codex: 0, Claude raised reviewer mapping and retained safety coverage | Explicit tier readers and safety-only fallback | ran: 1 flag; parent weak |
| 4 | Internal six perspectives: 0; Codex: 0; Claude scope/interpretation/aggregation concerns assessed by independent convergence lead | No implementation-changing residue | ran: 0 flags; parent weak |
| 5 (refresh, 19 Dec) | Codex gpt-6.3-astra: 3 (executor notice before the size measure; loose citation match before explicit master citation; migration copy to end of file), all in #3383's own code; lessons-aware: 0 | Three code fixes with regression tests (ruled in by Ladder Operations); size paragraph aligned to #4030; Related work added | ran twice on the whole text: 0 flags each |
| 6 (refresh, final) | Codex: 2 (bare '#N' taken as master; malformed entries skipped, main's own behaviour); lessons-aware: 0 | Bare '#N' no longer explicit, 'Rule #N' accepted, both collisions tested; malformed-entry skip left behind to its owner | ran twice on the whole text: 6 and 7 signal flags, dispositions below |

The round-2 conformance fit objection requested ordinary side-effects coverage already required by instar-dev; retain all eight questions in the implementation artifact. Its 24k-boundary flag was addressed by replacing the arbitrary slice with a complete-prompt transport budget.

## Independent reviewers

- spec_security_adversarial: security and adversarial, final round 3 concurred, zero design findings.
- spec_integration_performance: integration/deployment and performance/scalability, final round 3 concurred, zero design findings.
- spec_decisions_lessons: decision completeness and lessons-aware, final round 3 concurred, zero design findings, 4 frontloaded decisions, no cheap tags, no open user decisions.
- Actual external model findings are preserved in the JSON evidence alongside this report when complete.

## Foundation reviewed

write-trace.mjs, instar-dev-precommit.js, specReviewRoutes.ts, StandardsConformanceReviewer, feedback executor and its independent review prompt; actual jobs across all pool machines. The source-only registry checker, early Tier-1 branch, recursive trace staging and whole-prompt budget assumptions were independently contested.

## Refresh on current main (19 Dec 2026)

related-work-review-sha256: e8947b3bea1da6494bc5c92c8b75f305af8652dde9daab825cf8c58b432947d7

#3383 was carried onto main dc108dfd as a conflict refresh. Main's #4030 removed every size cap from the conformance check, so this change's 256-KiB pre-flight refusal was dropped; the executor keeps its own whole-prompt budget. The spec was edited for that, gained a Related work section, and lost two internal conversation numbers, so it went through rounds 5 and 6 on the changed text and code (round 6 is the Tier 2 cap). The round-6 bare-'#N' finding was fixed after the final round with a regression test and goes to Ladder Operations' independent delta review rather than a seventh round.

Standards-Conformance Gate, round 6 (signal-only, two runs on the whole text; every run reported): run 1 flagged 6, run 2 flagged 7 (the same 6 plus Observability). Dispositions:
- Judgment Within Floors (shared 180-second deadline across the context lookup and the POST): the deadline is the existing route's; a lookup that eats into it ends as unavailable, never as approval. Kept.
- Bounded Blast Radius (no client memory ceiling before the 12 MB server limit): the client reads the staged change it already reads for the trace; no new input source. Kept, noted.
- A Dispatch Supplies the Question and Withholds the Answer (reviewers see the advisory): round-4 left-behind item, unchanged: the full-context reviewer reconciles the signal with its own reasoning.
- Recall by Meaning (related-work search by name and keyword): the section states its limits per source; the reviewers searched again and added four items in round 5.
- Attributed Statements Trace to Their Source (authorization attributed without the words): the approval line names the standing constitution-only rule and the conversation; the original message number was removed for privacy. A verbatim trace is available on the agent's attribution record, not in the repository.
- Maturation Path: the change ships in the existing development review path with no new rollout switch (dark-window: none). Unchanged since round 4.
- Observability (run 2 only): every outcome is recorded as checked, unavailable or independently assessed; no new monitor.

## Left behind

Independent convergence lead spec_decisions_lessons judged round-4 Claude concerns against the actual user scope and existing source, not their labels alone:

- Outside the authorized Echo Bugs/feedback pipeline, the shared advisory does not promise universal independent fleet review. Builder-only self-service use is disclosed. This is scope precision, not a new fleet-wide reviewer requirement.
- The existing full-context reviewer assesses the actual change and reconciles tentative detector signals with its own reasoning. This is the prescribed Signal-vs-Authority pattern, not dispatching an expected conclusion. No blind extra review call is needed.
- Existing overseer passes aggregate checked/unavailable/independently-assessed outcomes in their existing ledger, implementing the declared outcome consumer without a new watcher.
- Round-3/4 source-conformance signals about transport derivation and parent fit were independently assessed: the established argv/ARG_MAX derivation exists at crossModelReviewer.ts:107–152; instar-dev Phase 4 already requires the separate eight-question side-effects artifact before landing. These are not additional design gaps. No code has yet proved implementation.
- Cross-model precision requests for terminology/mapping are recorded. The code and tests must show actual execution paths; this report does not claim runtime measurements.

- Round 6, malformed finding entries: the conformance parser skips array entries missing a standard or reason, so '[{"standard":"Rule 118"}]' yields zero findings with degraded false. This is main's existing behaviour (standards-conformance.ts on main, line 206), outside a conflict refresh; it goes to the conformance gate's owner as a separate fix.
- Round 6 precision: a test for a prompt just under the budget minus the notice; the narrow band where only the outcome record signals unavailability is now stated in the spec.

No unresolved material design finding is accepted as residue. Existing full-spec parent-rule and dual-provider conflicts are separate foundation defects to file through feedback; this change cannot claim those gates aligned.

## Proportion

Tier 2 review-pipeline change, four rounds of six in November plus two refresh rounds on 19 Dec (six of six); added machinery exists only for named secrecy, provenance, completeness and stale-evidence failures. No new semantic authority or recurring monitor.

## Convergence verdict

Converged at round 4 (18 Nov); refreshed onto current main through rounds 5 and 6 (19 Dec): round 5's three code findings fixed with tests, round 6's citation finding fixed after the final round and sent for independent delta review, one finding left behind as main's own behaviour. Independent convergence lead: spec_decisions_lessons. All six internal perspectives concurred. Actual external Codex and Claude reviews are recorded; the final Codex round has no design finding, and final Claude concerns were independently resolved as scoped above. Four frontloaded decisions, zero cheap tags, zero contested-cleared tags, zero user decisions. Approval is the agent’s engineering approval under Justin’s standing constitution-only review rule, not a claim that Justin reviewed this spec.
