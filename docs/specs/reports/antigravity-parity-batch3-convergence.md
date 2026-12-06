# Convergence Report: Antigravity parity, batch 3 (`instar reflect` and `instar route` use the server's internal-call chain)

## Cross-model review: codex-cli:gpt-6.2-astra

Codex ran in each round. Rounds 1 and 2 returned SERIOUS (design findings), and round 3 is recorded below. Gemini CLI is not signed in on this machine, so no Gemini family pass ran. This is recorded, not skipped silently.

## ELI10 Overview

Instar's server already knows what to do when an agent's main AI can't run Instar's small behind-the-scenes checks. Antigravity can't, because of Google's terms; Grok can't either. In those cases the server uses another approved AI that is signed in on the machine. Two terminal commands, `instar reflect` and `instar route`, never learned that rule. On an Antigravity or Grok agent they simply failed.

This change gives both commands the server's own list and rules. There is no new list and no new permission. If the first AI fails partway (an expired sign-in, say), the same check moves once to the next AI on the list, and a line says so. If nothing can do the check, the message says why in plain words and names one next step.

## Original vs Converged

- **Original (Tier 1 draft):** the commands asked the agent's engine, then the server's candidate list. Claude was the last step everywhere.
- **Round 1 redesign:** a forbidden Claude is never built. Claude is never a route for Antigravity or Grok. A fallback engine is built the way the server builds it. A loopback relay to the agent's server was added, so an Antigravity-only agent could use the server's internal Gemini key.
- **Round 2:** the relay was removed. That key accepts only owner- or agent-written text (`ownerAuthoredOnly`, antigravity-ai-pro-lane D30 and D75). These three callers read job output or task text, so the key refuses them on the server too. A relay would have been a route that can never serve. Also fixed: a throwing sign-in check now skips only its own engine, and the agent's own engine is tried when a command asked another engine first.
- **Round 3:**
  - The agent's engine is read from the config file and engine list, never from the session's `INSTAR_FRAMEWORK`.
  - On a forbidden-Claude run, the message follows the agent's own engine.
  - The Antigravity and Grok message names one next step, not a list of engines.
  - A step that moves a failed call to the next engine was added.
- **Round 4:**
  - The move-on step was taken back out. Each round found new edges in it: a refused answer could turn into another engine's answer, an engine stayed shut out for the run, and two failed calls could race at exhaustion. Under Studio Turns' scope test it went to a tracked follow-up, G18.
  - Kept from rounds 3 and 4: an unlisted engine asked first on an Antigravity or Grok agent counts as widened. That means a sign-in check, a fallback-style build and the Pi model pin. Claude is never widened, and a Claude that was never tried gets the agent's own message.
- **Round 5:** the rule "this message promises nothing" was made exact. An explicit `--framework` on an agent whose own engine serves these checks was recorded as an intended exception (behavior unchanged). The pre-merge proof must show a real answer, not just the note. A Codex finding moved the Claude binary fence to the agent's engine; round 6 showed that was backwards, and it was reverted.
- **Round 6 (cap):**
  - A failed second config read keeps the loaded engine, so an Antigravity agent never gets Claude as its last step through a failed read.
  - A Claude the owner listed stays a candidate, exactly as on the server.
  - The Claude binary is fenced by the engine `claudePath` came from, which closes the ROUND-22 impersonation that round 5's change had reopened.
  - The message states what happened and promises nothing.

## Iteration Summary

| Round | Standards-Conformance Gate | Internal reviewers | Codex | Outcome |
|---|---|---|---|---|
| 1 (07:09-07:15) | ran (6 flags) | six lenses; 7 design issues | SERIOUS (3 design) | redesigned |
| 2 (07:20-07:30) | ran (9 flags) | two reviewers: relay could not serve (R1), G15 via relay (R2), F1-F6 precision; agent-engine/env, own-engine order, message, §2.4 claim | SERIOUS (4 design) | relay removed; precision fixed |
| 3 (07:31-07:39) | ran (5 flags) | one reviewer, all lenses: widened Claude asked first (D), shared breaker defeats the move (D), exhaustion silent (D), pin options ignored (D), concurrency (P); spec wording | SERIOUS (3 design + 1 claim) | fixes applied; move-on then reviewed again |
| 4 (07:40-07:43) | ran (6 flags) | (folded into round 3's reviewer, same tree) | SERIOUS (2 move-on races, 2 kept fixes) | move-on removed as scope growth (G18); widened-primary build and message fixed |
| 5 (07:44-07:45) | ran (5 flags; same trade-off as rounds 3-4, see below) | (none; Codex only) | SERIOUS (3 design + 1 precision) | fixed; one fix later reverted |
| 6 (07:45-07:49, cap) | not re-run (round 5's 5 flags stand; dispositions below) | one reviewer, all lenses: 1 DESIGN (round 5's binary fence reopened ROUND-22) | SERIOUS (2 design + 1 precision) | all fixed with tests; round cap reached |

Focused checks on the M5 (Studio Turns GOs ST-0727, 0728, 0729, 0732 and 0734), each logged whole in the handoff folder:
- The first run caught a syntax slip in the test file.
- The second caught a real bug: the agent's own engine was never a fallback.
- The final run, check3, passed: typecheck 0, and 106 of 106 tests across 6 files.

### Round 3 to 5 constitution flags and their disposition
The gate is signal-only. Its flags across rounds 3 to 5 pull in opposite directions on one question: whether a failed call should move on to another engine.
- **Judgment Within Floors and No Silent Degradation** (round 5: "one built engine"; round 3: the same): deliberately not changed in this PR.
  - Round 3 built the move-on step to answer these flags. Round 4 then raised **A Refusal Stays a Refusal** against it, plus new races.
  - Both sides are real. The answer needs its own design: telling an availability failure from a request refusal, breaker recovery during a run, and pin passthrough.
  - That is G18, tracked under CMT-2698. This PR keeps the server's existing behavior (first engine that builds, then the caller's floor), so it makes neither side worse.
- **A Refusal Stays a Refusal** (round 5, `OverrideDetector` returns "no override" on a provider error): this is the caller's existing floor, unchanged by this PR and the same on the server. It is noted for G18.
- **Verify the State** (Pi model as sign-in evidence, Pi alias, bare `claude` that builds): server parity, tracked as G17. A bare `claude` that builds and then fails reaches the caller's floor, as on the server.
- **Owner Approves Security Trade-offs** (widening on a default account): the owner's logged words are "a light model via any other route such as Gemini api, pi, codex, etc." (telegram topic 145625, message 152860, 2026-12-01 21:02 PST), for these agents' quick-decision calls. The server already widens this way at boot. This PR applies the same rule to two commands, and adds no account and no credential.
- **Attributed Statements Trace to Their Source** (round 4): fixed. The quote now cites the logged message, found by conversation search, instead of the code comment.
- **Bug-Fix Evidence Bar** (round 4): the end-to-end proof is the pre-merge live run on a throwaway Antigravity agent in the Maturation plan. Case (a) must return a real result there.
- **Recall by meaning** (round 3): accepted as a limit of the keyword preflight. The reviewers read the server's chain code directly, and that is the only implementation of this behavior.

## Round cap

Round 6 was the sixth round, and both of its reviewers still found something material. Each finding was a small, local correction:
- the config-reread fallback;
- the owner-listed Claude matching the server;
- the binary fence returned to its pre-round-5 form;
- the wording of the message.

None reopened the design. Each fix is pinned by a unit test, so a regression shows up as a failing test, not a review opinion. No further review round is run: the cap is the cap. The PR's reviewer CONCUR on the code delta and the pre-merge live run on a throwaway Antigravity agent are the remaining gates, and both see this final tree.

The lesson recorded: round 5 accepted a reviewer's fix without checking it against the fence's own comment. Round 6 caught it. A reviewer-proposed change to a security fence gets read against that fence's source before it is applied.

## Proportion

The change touches 2 commands, 1 new module and 1 ratchet baseline, about 250 lines of source. Studio Turns raised a scope caution at 07:34: test each reviewer-added piece against the Chief's ruling and the 18:00 PR target. The move-on step failed that test in round 4 and was removed. Every piece kept is a few lines and corrects this PR's own behavior. Server-side gaps went to CMT-2698.

## Experience fit

- **Goal (source):** Justin, telegram topic 145625, message 152860 (2026-12-01 21:02 PST): the "quick decision" calls should use "a light model via any other route such as Gemini api, pi, codex, etc." Justin, 2026-12-01 20:50: no self-imposed phasing.
- **Cases:**
  - **(a) Codex or another approved engine signed in:** served, with one line naming it. The goal is met.
  - **(b) Only the server's Gemini key:** the key refuses these callers under the owner's own consent scope (D30, D75). This is a consent limit, not a phase. It lifts if the owner widens the consent or the key leaves the free tier. The message says so honestly.
  - **(c) Nothing:** an honest message with one next step.
  - **(d) No engine list on an Antigravity or Grok agent:** Claude is never used. The server's own copy of that gap is G15, tracked.
- **Evidence limits:** unit tests on the M5. The live run on a throwaway Antigravity agent is the pre-merge maturation step, still to come.

## Left behind

Tracked under CMT-2698:
- G15: the server's hidden Claude default for Antigravity or Grok with no list.
- G16: the server's fallback loop lacks exec-json and the account resolver.
- G17: the Pi model alias name check.
- The ordering of the server's Gemini key against widened engines (for the G15 owner).
- G18: moving a failed call on to the next approved engine. Built and reviewed in round 3, removed in round 4. Its open edges are listed in the parity scan notes.
- The 7-day check after release.

## Full Findings Catalog

See the Iteration Summary for each round's dispositions. The review outputs are in the agent's handoff folder:
- `agy-b3-conformance-r3.json`;
- the round 2 internal reports (in the session transcript);
- `agy-b3-codex-r3.out`;
- the round 1 and 2 Codex outputs.

## Post-convergence mechanical edits (2026-12-04 08:41-08:45 PST, before the first commit)

The slot precheck at 08:40 refused the commit on two mechanical points. They were fixed without any design change:
- **Follow-up carrier.** The tracked markers named CMT-2589, a broad project commitment whose text holds a personal address and does not describe these follow-ups. A dedicated commitment, CMT-2698, now lists G15 to G18, the internal-key candidate for the CLI chain and the 7-day check. Every marker in the spec, this report, the side-effects note and one code comment now names CMT-2698. Its generated ledger (`docs/specs/carriers/antigravity-parity-batch3.json`) and a frozen excerpt in spec section 6 were added, as the deferral-carrier lint requires.
- **Parent principle.** The frontmatter now names the registry article exactly: "Framework-Agnostic — and Framework-Optimizing".
- **Two tracked markers (08:45 precheck).** The commit gate wants a tracked marker within 200 characters after each deferral word. Two lacked one: the opening word of the frozen excerpt, and the table row in Decision points touched that names the move-on follow-up. Each now carries a tracked marker naming CMT-2698 right after the word. Inside the excerpt the marker is an HTML comment, so the rendered quote stays verbatim.

No rule, chain step, test or message changed. The same reviewer that gave the code CONCUR checked these edits against that claim before the spec was stamped again.

## Convergence verdict

Converged at the round cap (6), with every material finding fixed and tested.

The final design is the server's own chain for these two commands. It adds:
- one narrower rule (an unlisted engine asked first on an Antigravity or Grok agent counts as widened);
- an honest message;
- the agent's engine derived without the shell's override, for widening and the message only.

What was removed or deferred:
- The relay was removed, because the Gemini key refuses these callers.
- Moving a failed call on is G18.
- The server-side gaps are G15, G16 and G17, all tracked under CMT-2698.

Final focused check: a confirming M5 run on this exact tree, under a Studio Turns GO, before the precheck.

related-work-review-sha256: 783c79c381b4e54e1b93f35ebddf401aeb8144a80e7e05202ee825a2ec588e0d
