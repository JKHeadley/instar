# Convergence Report — PR Description Route (CMT-2708)

## Cross-model review: codex-cli:gpt-6.2-astra

The outside model (GPT-tier, through the agent's Codex login) ran in every round of both cycles.

## ELI10 Overview

Agents keep pull request descriptions truthful, because the merge checks read them. Today the governed way to edit one, the GitHub connector with an owner approval, breaks on almost every real description: the approval card can only show 2,500 characters, so a longer edit gets no card at all. The ungoverned way, raw `gh` commands, was used six times in three days. This spec builds three things, as the Chief of Staff decided (26863821).

The first is a complete approval card for long description edits. It shows every changed character, with nothing cut, and Justin approves it with Face ID in the Instar app. The approval is tied to the exact text he saw: if someone else edits the description first, the approval is cancelled and a fresh card is made. The second is a server-side check after each approved edit, which reads GitHub and records whether the approved text really landed. It never puts anything back by itself; problems go to the agent that made the edit first and to the Chief of Staff an hour later if still open. The third is a block on raw command-line description edits, which ships off. It turns on only after the card has worked end to end, first on a throwaway test agent and then on #3826, and it switches itself off again if the card stops working.

What it does not do: let Echo edit descriptions without asking. That design did not converge (first cycle, below) and is CMT-2831, pending Justin's 9 AM answer on running such edits through Echo's own GitHub account.

## Original vs Converged

**First cycle (rounds 1-6, wider scope).** The original spec added a standing grant so that Echo could edit its own pull request descriptions without asking. Six rounds kept finding security gaps. The root cause was that the connector's GitHub account cannot be known before an edit, and the trust journey reserves public writing in a person's name for per-action approval. That cycle ended convergence-failed (report version at commit 47d5999e8e). The Chief chose option A: narrow the scope and track the standing design separately as CMT-2831.

**Second cycle (rounds A1-A6, this scope).** What review changed:
- **Readback** started as a hook-driven callback. It became a server-side reader, so no session can forge or suppress a result and it works in every framework.
- **The card** started as a plain line diff that refused anything over the limits. It became:
  - a character-level diff for long lines;
  - lossless wrapping, with every control and invisible character shown visibly;
  - a separate line-ending entry, and context that shrinks before a refusal.
  
  So nothing is hidden, and almost every real edit fits one card.
- **Binding** started as extra fields on the existing approval record. It became new record types that older machines ignore, so the worst case on an old machine is an extra card, never an unapproved write. In detail:
  - one resolution per approval (sent or cancelled);
  - a holder-side lock per pull request so one baseline is used once;
  - the card's request marked for newer readers only.
- **Side effects before decisions** were moved: reads and records happen only on the lease holder, and blocked kinds answer first.
- **Rollout** started as "card on at ship". It became every switch off, the maturation ladder (test agent, then Echo, then fleet), a simulated Face ID proof before Justin sees anything, and continuous readiness. The guard steps aside by itself if the card path stops working.
- **Escalation** became caller-first. A closure from any session is recorded and still shown to the Chief.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| A1 | internal six lenses, codex, gate (9 flags) | 10 (internal 6, codex 4) | 6 precision | server-side readback; complete card; Face ID authority cited; baseline binding; maturation ladder |
| A2 | internal, codex, gate (12 flags) | 5 (internal 1, codex 4) | 8 precision folded in | character-level diff; separate record types; line endings; escaping; adaptive context |
| A3 | internal, codex, gate (13 flags) | 5 (internal 2, codex 3) | 8 precision folded in | holder-only reads; minReader 2 for the card request; one read before decision; readback for small edits |
| A4 | internal, codex, gate (12 flags) | 6 (internal 2, codex 4) | 4 precision folded in | single resolution key; target-first small-edit readback; self-heal to caller; fleet readiness |
| A5 | internal, codex, gate (12 flags) | 7 (internal 3, codex 4) | 4 precision | per-PR gate removed (deadlock); closure as signal; continuous readiness |
| A6 (cap) | internal, codex, gate (13 flags) | 6 (internal 3, codex 3), security 0 | see below | claim record replaced by a holder lock and a 15-minute window; readiness includes the approval and write paths and is published on change |

Standards-Conformance Gate: ran every round (A1 9 flags, A2 12, A3 13, A4 12, A5 12, A6 13).

related-work-review-sha256: 8cb15b4af398083df35f6034ff5487df70b366f76c658d1b139aad042e8d396b

## Proportion

Tier 2 capability: about 390 spec lines; two cycles of six rounds each. ⚠ That is heavy for the narrowed scope. The first cycle's rounds belong to a design the Chief has since moved out of scope.

## Left behind

The round A6 design findings were all non-security: the A6 internal reviewer found no path to an unapproved or unseen public write. They were fixed in the A6 revision. ⚠ That revision itself had no seventh review, under the six-round cap. It replaced the A5 mechanisms with simpler ones (no claim record; readiness published on change) rather than adding new ones. The implementation PR's second-pass review must read §3 "One dispatch per baseline" and §6 readiness specifically.

Accepted at the cap, non-security, with reasons:
- **Judgment Within Floors number calibration** (gate, every round): the 3,000/400/40 limits, the 5 s and 3.5 s read budgets, the 1/5/15-minute schedule, 6 retries, read concurrency of 4, the one-hour escalation, and the 5-card / 7-day promotion thresholds. The 40-entry and 3,000-character limits are the renderer's (external constraints). The rest are declared judgment-candidates with floors, defaults and arbiters, and the maturation review tunes them.
- **Shell guard location and duplication** (gate, every round): the deciding logic is the TypeScript constant, and its tests run the exact shell text. The tracked template copy follows the existing dangerous-command-guard pattern.
- **Lease handoff window** (codex A6): two machines could each admit one owner-approved edit during a handoff, the same window every one-action dispatch has under decision 13. No unapproved write results, and readback reports it. A fenced conditional write belongs to the trust journey as a whole, not this spec.
- **Identical bytes from another writer** while a split part is in flight (gate A6): a stated limit in §9, which readback reports.
- **Paginated single approval for edits over 40 entries** (codex A3, gate): needs the app to show more than 40 entries, so it is part of CMT-2831. Splitting at whole sections covers it until then.
- **Automatic split sequencing** (gate "No Manual Work"): the agent splits with the refusal's stated cut point; automating it is part of CMT-2831.
- **Related-work search breadth** (codex, every round): trust-journey §§4 and 6a outcome checks. The implementation must check whether readback can publish through the existing outcome-check mechanism before adding its own reporting, and reuse it if so.

## Full Findings Catalog

The per-round findings, verbatim reviewer outputs and the fix for each are in the round log kept with this report's working copy, summarized in the table above. First-cycle findings are in the report version at commit 47d5999e8e.

## Experience fit

- **Source:** Justin's words in topic 141385 ("User approval flows should almost always be just a few steps for the user and should be EXTREMELY CLEAR. The system should hand-hold the user through it."), Chief 26863821, app-trust-approval (Face ID as the approval).
- **Journey:** one Face ID card per long description edit, showing exactly what changes. Today he gets no card at all, and raw edits happen unseen.
- **Contrasting case:** a multi-section fix can take one card, because context shrinks before splitting. Very large changes take several cards in sequence, a stated cost until CMT-2831.
- **Limits of the evidence:** the card's rendering on the real phone is proven first in the simulator, then on #3826.
- **Disposition:** fits the Chief's decision. The ask-free path is CMT-2831.

## Edits after the convergence stamp

Three edits were made after the A6 stamp. Neither changes the design, and the spec was re-stamped for them:
- §6 now names the health surface its text already required ("the health report names the failure"): a DegradationReporter entry, `pr-description-readiness`, that clears when readiness returns. The builder asked which surface was meant, and this answers it.
- The card request's reader version moved from 2 to 3: #4224's bound board-policy card landed on main with version 2 first, and versions are one linear history. Same rule, next number; the category-grant reservation in trust-journey moves to the next free version.
- The frozen excerpts of CMT-2831 and CMT-2832 are inlined beside their tracked markers, with their carrier ledger, as the deferral-carrier check requires.
The implementation's second-pass review (three passes: v3, v4 and v5) is recorded in `upgrades/side-effects/pr-description-route.md`.

## Convergence verdict

Converged at the round cap (A6). The final round found no security-class problem. Its design findings were fixed in the A6 revision and flagged above for the implementation's second-pass review, and the remaining items are accepted as Left behind. The spec is ready to approve and build, for CMT-2708 by Mon 7 Dec 18:00.
