# The source check recognizes who “you” means in a direct reply

## What Changed

The record can now credit a verified recipient across Telegram conversations. A missing sender mark alone leaves the source unconfirmed.

## What to Tell Your User

When your agent quotes you in a Telegram reply, the source check can recognize you even if the quote comes from another conversation. You need do nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, four planned comparisons fail. The audit refuses an otherwise valid older message. A reply citing another conversation fails to credit its verified reader. A note and a reply with only an asserted recipient get a refusal for “you”. The initial check of an older message stops at the absent mark before distinguishing other reasons to refuse it. Invented messages cover matching and different senders, a forwarded message, explicit automation and agent marks, absent citations and a claim that overstates a request. The model answers are supplied by the tests. The pause check still requires positive evidence.
