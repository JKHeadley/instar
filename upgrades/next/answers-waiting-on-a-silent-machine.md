# You are told when an answer waits on a machine that does not respond

## What Changed

If an answer to you waits on a machine that has not responded for 15 minutes, your agent now says so in one line, with the conversation it belongs to. The line closes by itself. Before, the answer waited without a word.

## What to Tell Your User

If one of your agent's machines drops out with an answer to you on it, you get one line about it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation, in an exercise: one machine is cut off while an answer waits on it: one line must appear, and after its return the answer must arrive once and the line must close. To be looked at after the installation as well: what the line would say in the first 15 minutes. The line is sent through the real message adapter while quiet mode is on, and goes out later if the limit on notices held it. One case runs the real store and the real signed way between two machines: a machine with a bot token holds an answer, cannot reach the other, reaches it later, tells it exactly once, never sends the text, and reports the end. The other case runs the decision: no line while the machine is online, none before 15 minutes of silence, none for a machine that is not listed, one line per outage, closed on return. A restart is run with the real message store closed and opened anew: the line is not written again, also when the owner had closed it, and the next outage gets a line of its own. Without the change none of the five red cases reaches a comparison: two miss a function, two miss a class and one misses the constant of 15 minutes, because these parts are new.
