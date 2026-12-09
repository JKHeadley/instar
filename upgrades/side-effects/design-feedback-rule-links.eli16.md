# Feedback records and design rules point at each other (plain-English overview)

## What is wrong today

When the owner gives feedback about how a screen looks or behaves, it is written down as a feedback record (DF-0001, DF-0002 and so on), and any design rule it caused is added to the Design Standard. Nothing checks that the two agree. A record can name a rule that does not exist, or a rule can claim it came from a record that never mentions it. Over time the two drift apart and nobody can trace why a rule exists.

## What already exists

The manual design inspector already reads the Design Standard and its rule list, and earlier changes in this stack tied the first feedback record to the owner's request card.

## What changes

A small reader now opens each feedback record, reads its header fields and the rules it names, and compares them with the Design Standard in both directions. It reports a record that names a missing rule, a rule that names a record which does not mention it, and malformed header fields. Rule names inside code examples are ignored, so an example cannot create a false link. Three existing records (DF-0002, DF-0003 and DF-0004) get a header table (date, card, source message, relay), a list of the rules each one added or sharpened, and the rule named beside each problem, so they pass. They also quote the original message they came from, marked as not verified as the owner's own words.

## Safeguards

- It only reports. It cannot block a merge, change a file, or switch on any design check.
- It does not judge whether feedback is genuine or who sent it; that stays with the request card.
- It can be removed on its own with no stored data or settings to clean up.

## What you need to decide

Nothing. This is one approved part of the design check project, tracked as CMT-158.
