- **Harm:** The source check could mark a correct account of what someone said as wrong. It compared “you” with a name and treated a missing mark in an older Telegram message as evidence against the sender.
- **Smallest change:** Use the verified recipient of a Telegram reply for “you” and “your”. When the only gap is a missing sender mark in an older message, record the claim as unchecked. Neither that gap nor an unknown recipient calls for another model attempt.
- **Left out on purpose:** The model still judges whether the claim goes further than the source. When the model misses the whole text, the following limit applies to a claim with a usable source.

When the model cannot pick out the claims of a sent message, the daily audit looks at the text again without its conversation, so a "you" in it stays unchecked. When the model fails only at the later comparison, the claim stays unchecked and is not looked at again for that reason. An older incoming message without the mark that says who wrote it reads "unchecked" only after its sender, its forward mark and its author were looked at. With no verified reader, "you" stays unchecked before those looks. It only records; nobody is blocked.

That older message must pass the other checks on who sent it. A different sender, a known forward or evidence that an agent wrote it still rules it out.

# Side-Effects Review — Group: the source check recognizes who “you” means in a direct reply

**Version / slug:** `group-source-checks-for-direct-replies-and-older-messages`

**Change class:** correction — corrects: observed: the source check refused correct credits in direct replies and in older Telegram history — surface: attribution record

## Summary of the change

The check resolves the recipient before it looks up earlier claims. It looks up the source before leaving an unknown reader unchecked. The daily review and the live check both distinguish missing identity evidence from a model outage.

## Composition

The single member is upgrades/side-effects/source-checks-for-direct-replies-and-older-messages.md, with its plain record upgrades/side-effects/source-checks-for-direct-replies-and-older-messages.eli16.md and its release fragment upgrades/next/source-checks-for-direct-replies-and-older-messages.md.

## Decision-point inventory

Only the exact words “you” and “your”, ignoring case, use the verified destination for an unlabelled claim. A Telegram sender must match the recipient by account identifier.

## 1. Over-block

In record mode a refusal does not stop delivery. A genuinely different Telegram sender still fails the check.

## 2. Under-block

When the reader is unknown, the check stops after source lookup and leaves the claim unchecked. It cannot judge whether the quote supports the claim.

## 3. Level-of-abstraction fit

Simplest sound route: The source checker has both the claim and the destination. The message reader alone cannot identify the person being addressed.

## Framework generality

The server applies the same rule regardless of which agent framework wrote the reply.

## 4. Signal and authority

An unchecked message cannot prove who asked for a pause. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The pause check continues to reject missing sender evidence. A result left unchecked for missing identity evidence does not save a copy of the source as proof.

## 6. External surfaces

The existing source history records the result. No new setting, screen or notice is added.

## 6b. Operator-surface quality

The existing history shows who was credited or that the claim was unchecked. There is no new action, form or destructive control.

## 6c. Delight the user

A reviewer can distinguish a gap in an old message from a conflicting sender. The person receiving the reply sees no extra prompt.

- Screenshots: no visible change — no page, button or message to a person differs; the existing history keeps its words "unchecked" and "credited".

## 7. Multi-machine posture

The checking computer reads its own verified conversation binding. The cited message may come from another topic.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The record distinguishes missing evidence from evidence that somebody else wrote the message. Without the change, four planned comparisons fail. The audit refuses an otherwise valid older message. A reply citing another conversation fails to credit its verified reader. A note and a reply with only an asserted recipient get a refusal for “you”. The initial check of an older message stops at the absent mark before distinguishing other reasons to refuse it.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Missing sender marks and unknown readers do not by themselves schedule retries or count as missed model calls. The existing daily review can still sample a note again.

## Evidence pointers

tests/unit/attribution/attributionRuntime.test.ts, tests/unit/attribution/recordEligibility.test.ts and tests/unit/cos-owner-pause.test.ts. Without the change, four planned comparisons fail. The audit refuses an otherwise valid older message. A reply citing another conversation fails to credit its verified reader. A note and a reply with only an asserted recipient get a refusal for “you”. The initial check of an older message stops at the absent mark before distinguishing other reasons to refuse it.

## Seen before

- **Searched:** The source check, its daily review and the check for a pause request were compared.
- **Found:** Imported messages already have a separate unchecked result.
- **Difference:** Missing identity evidence now has its own reason and shares the rule against repeated attempts.

## Constitution check

One completed run, 113 standards, two possible points, answered here. Nothing was changed for them.

- **Should a failed comparison be tried again?** This change adds no such rule. The daily review stops trying a claim again only when identity evidence is missing, because asking the model again cannot supply it. How the review treats a failed model call stays as it is today. Such a claim stays marked as unchecked, and that mark never credits or blames anybody. Retrying failed calls within a budget would be a change of its own; the papers name the limit.
- **Why does the daily review read a note without its conversation?** That is how the review works today. It applies only when the model found no claims in the first look. The record then says "unchecked", which is true, and never "confirmed". Carrying the verified recipient into the daily review is possible later; the papers name it as a limit.

## Second-pass review

**Reviewer:** Constitutional Alignment, another session than the builder.

**Verdict:** PASS on the code, by reading, on 1 January 2027 (message 636b028e).

1. The reviewer read the whole difference and the judging function as it stands afterwards. Both points they had asked for are in.
2. The verified identity is compared before the older eligibility check, which also holds for rows written before this change.
3. The version without the repair differs only in the five source files.
4. They ran no test. The results stand in the evidence.
