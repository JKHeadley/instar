# A busy agent keeps a fresh summary of its recent work

## What Changed

The periodic update of the recent-work summary no longer waits without end for a pause of the agent: when its last update is three intervals old, it reads the session while the agent works. It has a daily token allowance of its own, of the same size as the shared one. Every update reads the last three texts of the agent, and the model is asked to name the work itself. In the record of phases only the newest agent entry of a turn is kept and only whole turns are dropped, so a phase the owner began in one or two messages stays.

## What to Tell Your User

After a long conversation is shortened, I now have a fresh note of what I was working on, also when I was busy the whole time. A new phase you start no longer drops out because I wrote a lot afterwards.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried on real conversations with a small model, nothing written: before, the summaries described the sample of tool results; with this change each names the work in hand and where it stands. That is the judgment of the author, and it does not show the way through a running server. That proof has a date: on 31 December 2026 another session reads ten live summaries drawn by lot, and the share of agents that were handed a fresh one is read on the project page. If it misses its aim, this change has not done its work. Cases: an agent that is never idle is updated at three intervals and not before, on both sides of the limit; the update runs when the shared allowance is used up, and still asks whether the agent is idle when it is not overdue; the own last texts are in every update; the request to name the work goes to updates and never to the message of an owner; a phase begun in one or two messages stays through many updates and many turns.
