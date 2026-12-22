# Two small repairs to the test line

## A failed read no longer leaves a passed change waiting

When a change passes its tests, the merge step asks a few questions before landing it. If one gets no answer, it refuses, which is right. But that refusal was treated like a bad test record, so nobody offered the change again until a slower check came round. On 21 December one change waited nine and a half minutes this way. Now, when the only problem is a failed read, it is offered again shortly after, at most three times, with every check repeated. A few failed reads also no longer use up a change's three merge attempts. If reads keep failing, the same alert as before is raised.

## The alert about a failing test machine is right

When another test machine fails three times in a row, an alert goes up. It said that this machine now runs every test itself. That is untrue when changes are set aside for that machine, because they wait, and a test already sent to it stays assigned to it. The alert now says which of these is the case, and the installed guidance names it.

## What does not change

No change lands on weaker evidence, and work is sent to the same machines as before.
