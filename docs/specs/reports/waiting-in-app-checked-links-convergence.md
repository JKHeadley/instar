# Convergence Report — A message that says something waits for the person elsewhere carries that item's link, and the link is checked

related-work-review-sha256: 7c66f7139ce08bfe73007e4a5bff1d8fabc28abadadbaf22d98db39fbbf26b78

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier outside review ran in every round (rounds 1 to 6), each on the spec text as it stood at that point.

## ELI10 Overview

On 29 November an agent told Justin an approval was "waiting in your app". There was no link, and nothing was actually waiting. Instar already has a check on outgoing messages (B26) that hands a message back when it mentions an earlier ask without linking it. It missed this message for two reasons. First, it skipped the first time something was mentioned. Second, it never checked whether a linked card was still waiting on the person.

This change closes both gaps. Any message saying something waits for the person elsewhere must link the exact item, even the first time. When the link is a Work Board card, the check reads who that card is really waiting on. If nobody is waiting on it (it is done, archived, back with the agent, removed, or one of the agent's own internal cards), the message is handed back. A card link this machine cannot open (missing or not yet created here) is also handed back, because tapping it would show the person nothing, which is what happened on 29 November.

The trade-offs: it stays an advisory nudge, so an agent can still send with a written reason. Every override is counted so a repeat shows up. Only cards get the "still waiting" check for now; approval pages and decision documents need their link but are state-checked in a scheduled follow-up (CMT-2743).

## Original vs Converged

- **Not-found cards.** Originally a card not found on this machine was "unconfirmed" and never fired. Review showed that the console's card page reads only the local board, so such a link opens nothing for the person. It now fires, with wording that tells the agent whether another machine may hold the card.
- **Who a card waits on.** Originally this was a fresh status list. Now it comes from the same lane the owner's board uses. The owner's waiting count keeps its own loop, so its number does not change. Removed and internal cards read as not waiting, and a removed card's title is never shown to the checker.
- **Lookup limit.** A 20-lookup cap was proposed, then dropped. The existing evidence budget already bounds the work, and card rows now go first so the claimed card is the last evidence cut.
- **No disk reads during review.** The project-app index is kept warm on every machine, including standbys. A cold index yields "unknown", never a slow read.
- **Settling action.** "Exact reply" now means the action the receiving system accepts. A hard fire on a chat "yes" beside an approval page was dropped, because one operation may accept both.
- **First asks.** A full ask in the message still passes, judged per ask, so a second, separate unlinked approval in the same message still fires.
- **Graduation.** B26's fleet decision now reads the new rule's records too, graded by prompt version and ask type. It is tracked as CMT-2746.
- **Gate-held operations.** The agent links the gate's own approval item and never a hand-made card. This rests on the ratified clause's "exact reply that settles it".

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | all six + codex + conformance | ~20 | 0 | (1a)/(1b) split, owner lane, only-'nobody' fires, scope to cards, CMT-2743 |
| 2 | all six + codex + conformance | 12 | 0 | removed/internal cards, count unchanged, budget instead of cap, override examples, v2 graduation, CMT-2744 |
| 3 | codex + conformance (internal converged) | 3 | 0 | not-found fires, settling action, registry basis |
| 4 | codex (internal converged) | 3 | 0 | confirmed miss vs unknown, cold-index bound, narrowed settling rule |
| 5 | codex, internal (1) | 4 | 1 | warm index on every machine, notChecked count, suggestion-only settling |
| 6 | codex (cap) | 3 | 1 | per-ask pass, warm after the verdict, rubric by version |

## Proportion

Tier 2 spec, about 290 lines. Six of six rounds were used. That is high for an advisory refinement, but the outside reviewer kept finding real edges in how cards replicate and how gates settle.

## Left behind

- Firing on `'someone-else'` when the recipient is the owner: B26 has no reliable recipient fact (owner topics can include team members). Carried with CMT-2743.
- A hard fire on a chat "yes" beside an approval page: suggestion text until an accepted-action fact exists. Carried with CMT-2743.
- PRECISION, round 6: the related-work searches are self-reported; PR 3788's shared decoder `parseAgentLink` is reused rather than new parsing.

## Full Findings Catalog

Per-round findings are kept with the project record: `.instar/state/handoffs/card-standard-audit/row5b/converge/` (r1-*.md, r2-*.md, codex-r1..r6.json, conf-r1..r3.json, spec-r1..r6.md snapshots).

## Convergence verdict

Stopped at the round-6 cap. Every DESIGN finding through round 6 was fixed in the text except the two above, which are accepted because neither concerns safety, security or data loss and both can only under-fire an advisory check. The spec is ready to approve and build.
