# Side-Effects Review — a malformed field on a "neither" clause no longer voids the claim arbiter's verdict

**Version / slug:** `claim-arbiter-neither-clause-normalise`
**Date:** `2026-12-13`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: the completion-claim arbiter threw away a whole turn's verdict when the model wrote an out-of-list actionKind or a non-boolean corroborated, even on a clause labelled neither whose fields are never read; on this agent that was 8 to 15 percent of turns every day from 6 to 13 Dec (parse:bad-corroborated and parse:bad-action-kind are the two largest failure branches), so the 7-day under-5-percent failure gate could never be met — surface: ClaimClauseArbiter output parser

## Summary of the change

The completion-claim verifier stays observe-only until seven complete days each have a failure rate under 5%. The live rollup on this agent (6 to 13 Dec) shows 8 to 15% failures a day. Most are two parser refusals on the arbiter model's output: `bad-corroborated` (79 of the last 200 failure rows) and `bad-action-kind` (71). The rows are content-free by design, so the exact bad values are not recorded.

- `src/monitoring/ClaimClauseArbiter.ts`, `parseClauseArbitrationDetailed`: when a clause's label is `neither`, an out-of-list `actionKind` becomes `other`, an out-of-list `completionScope` becomes `none`, and a non-boolean `corroborated` becomes `false`. Those are exactly the values the parser already gives a clause the model omits. Every other label keeps the strict refusals.
- `tests/unit/turn-evidence-completion-verifier.test.ts`: one test covers both sides. Three malformed neither clauses each parse to the omitted-clause default. A completed-assertion clause with a bad kind or a string corroborated, and a future-commitment clause with a null corroborated, are still refused.

Not known until it runs live: what share of the two refusals sat on neither clauses. If most sat on other labels, the rate falls less and the gate stays closed. That is the same outcome as today, with nothing worse.

## Seen before

Searched: claim arbiter invalid output bad-corroborated | completion claim verifier failure gate never met | neither clause malformed action kind (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-12 ruling the Chief ruling log (neither degradation is new in (the list resets at each restart). unjustifiedStopGate.malf…); 2026-05-22 memory feedback_gsd_methodology_cherrypick_priorities.md; 2026-08-17 chat a conversation (an advertised-interface lint); 2026-07-01 memory instar-bench-v1-model-routing.md
Differs: none of the hits is about this parser. The 12 Dec ruling is a different gate's malformed-output note, and the others are unrelated. The gap-fix leftover list (8 Dec) named this item ("the arbiter's invalid-output and provider-error fix before gate.met") without a fix. This change addresses the larger invalid-output half. The provider-error half (13 to 24 a day) is the model provider failing, not the parser, and is left as it is.

## Decision-point inventory

- Arbiter output parsing: a neither clause's unused fields are normalised instead of refused. No routing decision reads them, and the label itself is still checked strictly. The authority to suppress a claim still needs a strict, well-formed completed-assertion clause.

## 1. Over-block

Less over-block: a well-labelled turn whose only flaw was an unused field on a neither clause now arbitrates instead of failing.

## 2. Under-block

Unchanged. A completed-assertion or future-commitment clause with a bad field is still refused, and the whole turn still fails closed.

## 3. Level of abstraction

Right layer: the parser is where model output is validated. The prompt is unchanged, so no model behaviour shifts.

## 4. Signal vs authority

The verifier is a signal until its own failure gate is met. This change makes no clause more authoritative: a neither clause carries no authority before or after it.

## 5. Interactions

The verifier reads only completed-assertion clauses (`CompletionClaimVerifier.ts` filters on that label), so normalised neither fields never reach a decision. The failure ledger counts fewer invalid-output rows, which is the intent.

One shift once the verifier is live (not today: it is observe-only until its 5% gate is met). routes.ts (about line 44047) skips the route's own commitment registration when the verifier is live and the arbitration is authoritative. Before this change, a turn with a malformed neither clause was invalid, so the route fell back to its own registration. After it, that turn is authoritative. So a real commitment that the model mislabels neither, with a malformed field, would go unregistered where the fallback used to register it. This is narrow, and gated by the same 5% switch.

## 6. External surfaces

None. No message, page or route changes. GET routes that show the gate report a lower failure rate once it runs.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface changes.

## 6c. Delight the user (Delight the User standard)

No page, text or layout changes, so there are no screenshots.

## 7. Multi-machine posture

Machine-local, as before: each machine's verifier keeps its own failure ledger. The parser is pure code and identical on every machine.

## 8. Rollback cost

One revert. No data migration. The ledger rows stay valid.

**Screen 998 (13 Dec 2026 13:24 PT) was red on two test-only causes, both fixed:** (1) three cases in tests/unit/completion-claim-failure-ledger.test.ts used a 'neither' clause to reach the bad-action-kind, bad-completion-scope and bad-corroborated branches; this change normalises those for 'neither' on purpose, so the cases now use an assertion clause (still strict, so the branches stay covered) and a new case asserts the 'neither' forms succeed. (2) the upgrades/next fragment lacked the '## ' sections the release-note test requires. No source changed.

## Second-pass review

**Reviewer:** Small Failures, an independent session that wrote none of this change, 13 Dec 2026 12:29 PT: CONCUR from source on a3b1d966 (label validated strictly before the normalising branch; only a neither clause is normalised, to exactly the omitted-clause default; other labels still refuse; the only in-repo readers of clause fields filter to completed assertions). Noted the routes.ts fallback shift once live, now recorded under Interactions.
