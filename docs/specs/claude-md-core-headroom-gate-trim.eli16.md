# The always-loaded instructions get room back

Every agent session starts by loading a fixed core of instructions. That core has a size limit, and a test fails any change that leaves less than 2,000 characters free under it. On 8 December main had 2,005 free, so the next change adding even one line to that core would have failed after its long test run.

The part about the outbound message gate held a long how-to: which fields to set when you agree or disagree with a nudge, the exact relay-script flags, and how to tell whether nudges are switched on. That how-to now lives in a reference file the agent reads when a nudge arrives. The core keeps the rules an agent needs at the moment it sends: revise the message or override with a reason, never drop it or loop, and the two hard stops (a live password or key in the text, and quitting on yourself) that nothing overrides.

The core goes from 2,005 to 4,633 characters free (with Telegram on). Nothing is deleted: every moved sentence appears once, in the messaging reference file.
