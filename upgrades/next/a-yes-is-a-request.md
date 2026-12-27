# A yes to the agent's offer is kept as a request

## What Changed

The record of what a person asked for kept a yes to an offer of the agent as a mere answer. Now a yes that starts work is a request like any other: the yes word for word, and beside it the piece of the agent's message it answers, marked as the agent's words. Of the agent's last message the last 4,000 characters are read instead of the first 1,200, because the offer usually stands at the end.

## What to Tell Your User

When you say yes to something I offered, it now stands on the list of your requests, and I check whether it was done.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two tests in the existing file: a yes to an offer at the end of a long message becomes a request that shows the offer as the agent's words; and a yes that leaves open which of two offers it means names both, while a piece that does not stand in the agent's message is left out.

The installed question and the new one were asked about real messages, with the same model the server uses. The words stay out of this record.

- **Ninety-eight messages that the record holds as a mere answer:** with the new question 48 became a request and 25 more were tied to a request that already stood there. The rest are codes, sign-ins, addresses and steps of the person.
- **Twelve yeses whose work is unfinished or not proven:** none became a request with the installed question; with the new one eight, nine and eight in three runs.
- **Too much:** three of the 48 only say that the person is ready for a step or wants a code again.
- **Forty-five ordinary messages:** the installed question found a wish in 33 and 31 of them in two runs, the new one in 31, 36 and 33 in three. The new answer takes nothing away from them.
- **The second look:** once a day the server asks its stronger model again about every message kept as an answer. Of the 25 that were left it moved nine more to requests; one of those only says that a step is done.
- **The quoted piece:** 49 of 54 pieces stood word for word in the agent's message. The other five are left out by the code.
