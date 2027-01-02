# The source check recognizes who “you” means in a direct reply: side effects

**Change class:** correction — corrects: observed: the source check refused correct credits in direct replies and in older Telegram history — surface: attribution record

Tier 1. Runtime file: src/core/attribution/AttributionAudit.ts, src/core/attribution/AttributionService.ts, src/core/attribution/attributionRuntime.ts, src/core/attribution/recordEligibility.ts and src/core/cosOwnerPauseSource.ts. Test file: tests/unit/attribution/attributionRuntime.test.ts, tests/unit/attribution/recordEligibility.test.ts and tests/unit/cos-owner-pause.test.ts.

- **Harm removed.** The source check could mark a correct account of what someone said as wrong. It compared “you” with a name and treated a missing mark in an older Telegram message as evidence against the sender.
- **Smallest change.** Use the verified recipient of a Telegram reply for “you” and “your”. When the only gap is a missing sender mark in an older message, record the claim as unchecked. Neither that gap nor an unknown recipient calls for another model attempt.
- **Left out on purpose.** The model still judges whether the claim goes further than the source. When the model misses the whole text, the following limit applies to a claim with a usable source.

When the model cannot pick out the claims of a sent message, the daily audit looks at the text again without its conversation, so a "you" in it stays unchecked. When the model fails only at the later comparison, the claim stays unchecked and is not looked at again for that reason. An older incoming message without the mark that says who wrote it reads "unchecked" only after its sender, its forward mark and its author were looked at. With no verified reader, "you" stays unchecked before those looks. It only records; nobody is blocked.

That older message must pass the other checks on who sent it. A different sender, a known forward or evidence that an agent wrote it still rules it out.
- **Over-block and under-block.** A correct claim can still be judged too broad. The model’s judgment is unchanged.
- **Failure.** A new claim without a citation still fails the source check. A found source with no verified reader for “you” stays unchecked.
- **Does the server wait?** The send check runs in the background. A verified reply can now reach the ordinary model review.
- **Layer and authority.** An unchecked message cannot prove who asked for a pause. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The checking computer reads its own verified conversation binding. The cited message may come from another topic.
- **External surfaces.** The existing source history records the result. No new setting, screen or notice is added.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

- **Searched:** The source check, its daily review and the check for a pause request were compared.
- **Found:** Imported messages already have a separate unchecked result.
- **Difference:** Missing identity evidence now has its own reason and shares the rule against repeated attempts.

## Constitution check

One completed run, 113 standards, two possible points, answered here. Nothing was changed for them.

- **Should a failed comparison be tried again?** This change adds no such rule. The daily review stops trying a claim again only when identity evidence is missing, because asking the model again cannot supply it. How the review treats a failed model call stays as it is today. Such a claim stays marked as unchecked, and that mark never credits or blames anybody. Retrying failed calls within a budget would be a change of its own; the papers name the limit.
- **Why does the daily review read a note without its conversation?** That is how the review works today. It applies only when the model found no claims in the first look. The record then says "unchecked", which is true, and never "confirmed". Carrying the verified recipient into the daily review is possible later; the papers name it as a limit.

## Framework generality

The server applies the same rule regardless of which agent framework wrote the reply.
