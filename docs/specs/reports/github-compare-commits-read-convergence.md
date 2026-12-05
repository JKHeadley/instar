# Convergence Report — The registered GitHub commit comparison is a read

## Cross-model review: codex-cli:gpt-6.2-astra (ran in all six rounds)

Each of the six rounds ran three kinds of check:

1. **Internal Claude-family review.** Round 1 used six separate reviewers (security, scalability, adversarial, integration, decision-completeness, lessons-aware). Rounds 2–6 each used one reviewer covering all six lenses against the staged code.
2. **External cross-model review** through the agent's own Codex CLI (gpt-6.2-astra).
3. **The constitution conformance check** (`POST /spec/conformance-check`, 106 standards).

Gemini is not signed in on this agent, so no Gemini pass ran.

Codex returned MINOR ISSUES every round. Its design findings were:

- round 1: an imported machine with its server unreachable needs a test;
- round 2: test the all-legacy offline case;
- round 3: specify the fixture state for the installed-agent replay;
- round 5: make the name list immutable.

All four were folded in. Rounds 4 and 6 found no design issues.

## ELI10 Overview

GitHub's "compare commits" tool only looks at the difference between two versions of the code. The safety check did not recognise the word "compare", so it treated the tool as something that changes things. As a result, the owner got approval cards for a harmless look.

The fix teaches the server and the local safety hook the two exact registered names of that one tool, and nothing else. Look-alike names still ask. Real changes to GitHub still ask. No permission is widened.

Review changed how the fix is built:

- The hook and the server now read one list.
- That list is checked in the same order in both places.
- The list cannot be changed while the program runs.

Review also made the proof stricter. Before merge, a disposable test agent runs the real hook with the input the 3 December session recorded. After the update, a real comparison on Echo must return its result and add no card, and that check is tracked so it cannot be forgotten.

## Original vs Converged

- **Originally**, the hook carried its own copy of the two names and checked them last. **After review**, the hook is generated from the server's list, checks it first (the same precedence as `deriveEffect`), and a drift test pins this.
- **Originally**, the server list was a mutable exported `Set`. **After review**, it is a frozen array, so no importer can change it at runtime and drift from the copy built into the hook.
- **Originally**, the only offline claim was "fails closed". **After review**, tests pin two cases:
  - An imported machine with an unreachable server refuses both spellings.
  - An all-legacy machine lets them through with no server call. This was already the behaviour, and stating it makes the exception visible.
- **Originally**, the pre-merge proof was a call to `POST /operations/evaluate`, and on Echo a deliberate canary plus 24 hours of history. **After review**:
  - The proof is a replay through the installed hook on a disposable agent with a recorded fixture state.
  - Negative controls run only on that disposable agent.
  - On Echo, a real comparison must return its result and add no new request ID or tied Needs-you row. That check is tracked as CMT-2709.
  - There is no fixed waiting window.
- **Originally**, the spec said every other name "keeps the unknown-action rule". **After review**, it says each keeps its existing classification. It also names the deliberate exception to Trust Journey decision 2 / §6a: the names sit beside the table so that no grant route is enrolled.

## Iteration Summary

| Round | Who flagged | Design findings | Changes |
|---|---|---|---|
| 1 | Codex (2), constitution (4 then 3), security/adversarial/integration/decision/lessons (precision only); scalability clean | 3 | Single-source hook list; installed-hook replay with negative controls on the disposable agent only; no 24-hour window; offline-refusal test; precedence matched; wording |
| 2 | Codex (2), constitution (3); combined reviewer precision only | 1 (all-legacy offline test; the literal-set assertion already existed) | All-legacy test; accepted-residual paragraph; incident evidence; request-ID comparison; 320-limit note; parent principle |
| 3 | Combined reviewer (1), Codex (1), constitution (4) | 2 | Fixture state for the replay; all-legacy wording corrected; CMT-2709 opened before merge |
| 4 | Codex precision only; constitution (2) | 0 | Observed vs constructed spelling; result-received criterion; generation expression spelled out; 30-day by-meaning merged-title search |
| 5 | Combined reviewer (1), Codex (1), constitution (2) | 2 | Frozen list; online all-legacy test proves no server call; fixture condition names write/modify/delete |
| 6 | Combined reviewer precision only; Codex precision only; constitution (2, both repeats addressed below) | 0 | Wording: list not set; incident refusal stated as observed; positive controls require the `not-gated` read decision; dashboard Needs-you page checked |

## Constitution flags that recurred and were cleared

- **Verify the State, Not Its Symbol (rounds 2–6).** The read label rests on the raw tool name. This is an accepted residual, documented in the spec, for three reasons:
  - The hook receives only `tool_name` and `tool_input`, so no per-call binding to the verified connector exists at that layer.
  - The `mcp__<server>__` prefix comes from local MCP configuration, which only an actor with local write access can change.
  - Every existing verb-rule read relies on the same trust.

  Identity and Security accepted this in 50cca18c and concurred on the final source in e02eb26d.
- **Live-User-Channel Proof / Bug-Fix Evidence Bar (rounds 1–6).** A disposable agent has no GitHub connector sign-in, so the real-connector call cannot run before merge. The pre-merge replay covers everything this change touches. What it leaves untested is the session's hook dispatch and the connector's network call, which the change does not touch. The real call follows on Echo with positive evidence (the comparison result received), checked through both `GET /needs` and the owner's dashboard page, and tracked as CMT-2709.
- **No Deferrals (round 3).** Cleared by opening CMT-2709, with a follow-through beacon, before merge.

## Decision completeness

- 3 frontloaded decisions:
  - the scope is the two exact spellings;
  - no grant route is enrolled;
  - withdrawn cards stay withdrawn.
- 0 decisions marked cheap to change later.
- 4 invariant rows were contested and held.
- No open user decisions. No fixed limits.

## Convergence verdict

Converged at round 6. No reviewer, external or internal, raised a design finding in the final round, and the remaining wording findings were applied. Identity and Security concurred on staged source tree fb04e068; only the spec text changed after that. The spec is ready for the agent's own approval under 2.0 Rule 82: it amends neither the constitution nor a protected path.

## Related work

The registry and its evidence are in the spec's Related work section. Digest of the reviewed spec body:

related-work-review-sha256: 70119ffbb823102adc98928d2c9bc626cb90842d45b6734353f3f66b62dda78c
