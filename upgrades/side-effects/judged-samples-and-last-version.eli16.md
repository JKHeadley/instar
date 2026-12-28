# Judged samples are kept and a sleeping computer keeps its version

**Change class:** correction — corrects: observed: on 27 December 2026 the decision record held not one decision with a verdict of an outside reader; what somebody had read and judged by hand could not be entered anywhere; read in the running system on 27 December 2026, the versions of the other machines are known only from their reports since the last start of the server and stand only in memory, so after a restart a machine that is asleep has none and an everyday answer on the phone asks for Face ID again — surface: the decision record and its read route GET /decision-quality and how an everyday answer is confirmed on the phone

These two small changes are tested together.

When your agent reads a sample of its own model decisions and judges each one, it can now keep the result: right, wrong or not to be told. No decision and no grade changes by it.

When you answer an everyday question on your phone, one touch is enough, provided all your computers can read such an answer. Your agent now remembers what each computer last reported, also over a restart. Whenever something is unclear, Face ID is still asked for.

To undo both, revert the change.

## Verdicts of a judged sample get their own place

An agent asks a model many small questions all day. Is this message fine to send? Is this work really finished? Each answer is written into a record.

Some answers can be checked by a simple rule later. Many cannot. For those, somebody has to read the case and say: that was right, or that was wrong. Until now there was no place to write that down.

Now there is one. A session that has read some cases hands in a short list: which case, right or wrong, sure or not sure. The server writes down which conversation handed it in. It does not take a name from the list.

Nobody may judge their own work. If the record knows that a case belongs to the same conversation, the whole list is refused. For many old cases the record does not know it. Then the judge has to say it, and the count shows that it rests only on their word. These two counts are never added together.

A list is taken whole or not at all. Sending the same list twice changes nothing. Changing a verdict later is refused.

To undo the change, revert it.

## A sleeping computer keeps its last reported version for everyday answers

Think of a shop with several branches. A customer may sign for small things with initials, but only when every branch knows that rule. The main shop asks each branch once which edition of the rule book it uses, and keeps the answers in its head.

Every time the main shop opens again, the answers are gone. A branch that is closed that day cannot be asked, so all customers have to show their passport again, for a branch whose answer was known the evening before.

From now on the last answer of each branch is written down. If a branch goes back to an older book, that is written down too, over the earlier answer. If a branch changes hands, its old answer no longer counts. And if there is any doubt, the passport is asked for, as before.

To undo the change, revert it.
