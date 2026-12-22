# A spec review on a busy machine waits for a turn instead of reporting a false timeout

## What happened

Before a design is built, a model from another company reads it and looks for problems. That review goes through a shared gate on each machine that lets at most eight model programs run at once, so a busy machine does not grind to a halt.

Anything asking for a turn at that gate waits at most five seconds. That is right for quick background checks, but a design review is happy to wait. On a busy machine the review never got a turn, gave up after five seconds, and the message it left behind contained the word "timeout". The review script read that word and reported that the reviewer had timed out, even when it had been told it could take ten minutes. People looking at it reasonably thought the reviewer itself was broken, when it had never started.

## What changes

A review now waits for a turn as long as the review itself is allowed to take, unless the machine's owner set a different wait. Everything else on the machine keeps its five seconds, and the limit of eight at once does not change. If a review still finds no turn in all that time, it now says "capacity-unavailable", which tells the reader the machine was full, not that the reviewer was slow.

## How we know it works

New tests check that a refused turn is named capacity-unavailable, whether it arrives as the typed error or only as text, and that a real reviewer timeout is still called a timeout. Others check, without running any reviewer, that a review asks for a wait equal to its own time limit (the default, a configured one, or one given by hand), that the owner's setting wins, and that everything else keeps its five seconds.
