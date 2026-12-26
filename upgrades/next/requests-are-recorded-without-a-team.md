# The owner's requests are recorded without a team record, old ones quietly

## What Changed

Your agent now records what you ask for even if you never set up a team. Messages from before are caught up quietly.

## What to Tell Your User

Nothing to do. The page "What you have asked for" fills up over the first days. If an old request still matters to you, write about it once, and the agent follows it like a new one.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Before, on 25 December 2026: 0 requests, while messages were waiting. With the repair but without the quiet part, a trial on a copy where every message counts as a request gave 36 letters after the first full review. With the quiet part, a trial with 1,106 made-up messages gave 0 letters and 0 drift lines over three full reviews; one step took 6 ms in the middle and 71 ms at most. Fifteen new cases, all fail without the change. The two newest, about an old complaint and about joining an old request with a current one, fail there already at their start, because the old program records nothing. That they catch these two ways to a letter is shown by a trial on the version just before the repair, e9196683, on 25 December 2026: each of the two ways gave one letter there and gives none now. Going through the log: a message of the owner is recognised once the owner is known, others stay unproven; ten a step and nothing new at a second start; waiting and going on where it stopped; and nine kinds of rows, of which only the owner's own direct message counts. The review: three full reviews and a light one without a letter although the old request is stuck, while a new one gets its letter; a later message makes an old request current; new ones are checked first; every old one gets its turn; more than sixty old ones do not keep two new ones about the same thing from being joined, and a new one is ranked before the old ones; the short review every few hours leaves the old ones alone; an old message is not compared with requests made after it; an old complaint does not reopen a request that is done; and an old request is not joined with a current one. End to end: a real server on a ledger written by the earlier version lists the owner's old message and nobody else's, sends nothing in three full reviews, and records a new message.
