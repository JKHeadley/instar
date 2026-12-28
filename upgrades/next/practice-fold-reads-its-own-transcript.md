# A practice fold reads the size of a conversation from its transcript

## What Changed

A practice fold of the context budget takes the size and the pace of a conversation from its own transcript instead of the token ledger. Its log also keeps the kind of each objection, and for each question whether the packet held the item and whether it was looked up.

## What to Tell Your User

Your conversations keep their whole context. Your agent can now test more often, beside a conversation, whether a shorter context would lose anything you said.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried on real transcripts of large conversations: each gave a size, in at most eight milliseconds. Cases for a ledger that is behind, a compaction without and with a later answer, the answer of a helper, a notice without tokens, a torn line, and no transcript. Each kind of objection gives its one fixed sentence, an unknown kind is left out, and the log refuses words.
