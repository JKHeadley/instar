# Agent-speed deadlines review

related-work-review-sha256: 0d644504fc650f034d616d4b006fc5a95b31d9a27576f92e3a57a5f77e2359ff

## ELI10 overview

An agent should look up what it needs and estimate from the work and any real wait. When it gets an estimate badly wrong, it records what happened in the existing work record. Instar gives new and existing agents the same instruction.

## Experience fit

The owner asked to document badly padded estimates and recognize how quickly agents can retrieve information and act. A routine lookup should happen now, and a verification run with no reliable end time should get a named check-in. Updating an open commitment and recording actual completion are different actions. The final wording covers both and preserves the original estimate. [Owner's direction](https://t.me/c/3742343280/141385/152682) · [Fleet-wide scope](https://t.me/c/3742343280/141385/152685)

## Iteration summary

1. The lessons-aware and decision review found that an unknown wait needed an explicit check-in and that completed work should preserve the original estimate. Integration review found that reference-mode Claude and Claude-free agents needed core placement. Both findings changed the design. Standards-Conformance Gate ran and flagged that guidance would not enforce behavior, evidence attribution, and follow-through measurement.
2. The independent integration and experience reviews confirmed the core layout, common update paths, and wording. Claude Opus 5.5 asked for evidence about the reference refresh, legacy operator text, and rollout on updates. The updated source, tests, and spec resolved those questions. Standards-Conformance Gate ran and flagged the remaining difference between giving guidance and enforcing it.
3. GPT-6.2 Astra found Markdown contexts where heading detection or insertion could change what an agent sees. It also asked for a full-layout upgrade fixture. The helper now uses the project's Markdown lexer, preserves leading metadata and indentation, and the upgrade fixtures exercise idempotency. Astra concurred on the narrow final delta. Typecheck and all 96 focused tests passed on that delta.

Standards-Conformance Gate ran on the final spec body and returned four advisory flags. Three concern the absence of automated pre-estimate evidence, completion comparison, and outcome measurement. The fourth concerns the same-title guard for operator instructions. This scoped change places the guidance in core output and deliberately preserves an operator's existing same-title section in full and non-Claude files. Its delivery tests assert the text itself. No estimate detector or metadata recorder was added.

## Proportion and remaining effects

The actual delivery change is bounded to generated and upgraded instruction files. The tests cover initialization, update, and byte preservation. No new authority, gate, remote call, or fixed behavioral limit. The separate article proposal is outside this PR.

## Verdict

The final related-work, delivery, and maturation plan were independently reviewed and are ready for draft review. The original operator examples stay linked.
