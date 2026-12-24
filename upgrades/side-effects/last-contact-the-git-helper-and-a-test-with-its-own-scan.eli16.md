# A lost computer's conversations can move, and a helper is left alone

**Change class:** correction — corrects: observed: on 2026-12-24 two machines of an agent that were in contact within two minutes had stamps of 18 and 21 December in its machine list, and a stamp older than seven days bars their conversations from moving; in the 7 days to 24 December the watchdog stopped Claude Code's own git helper 13 times — surface: the release of conversations held by a machine that went silent; session watchdog, stuck-command check

These three changes share no file and are tested together. The first asks when a computer was really last heard from before its conversations move. The second stops the watchdog from taking a helper of Claude Code for a stuck command. The third makes one test independent of how busy the computer is; it changes no program.

## A silent machine's addresses are judged by its last contact

An Instar agent can live on several computers. Each conversation is looked after by one of them. If that computer goes away, for example because a laptop was packed for a trip, another one should take the conversation over.

That must not happen too easily, or two computers would answer the same person. So the agent first checks several things: Has the computer been silent for a while? Can it be reached at none of its addresses? Are those addresses recent, or has it perhaps moved to another network long ago?

The last question was answered from the wrong place. The agent looked at a date in its list of computers. But that date only changes when something about the entry changes, a bit like the date on a contact card. It does not say when you last spoke. On 24 December one computer had talked to the agent less than two minutes before, and its card still said 18 December. After seven days the agent thought: too old, I do not trust that. Then no conversation could move.

There is already a second note that says when each computer was really last heard from. It is kept when the agent restarts. The agent now reads that one.

All the other checks stay. A computer never heard from, silent for a week, or removed from the list is refused as before. The takeover is still in practice mode by default, where it only writes down what it would have done.

To undo the change, revert it; nothing is stored differently.

## The watchdog leaves Claude Code's own git helper alone

The watchdog looks after sessions. When a command runs for more than three minutes, it asks a small model whether the command is stuck. If the answer is yes, it stops the command.

Claude Code itself starts a helper in each session. The helper tells it which files changed, and it is meant to run for a long time. New copies start all day, and many run for minutes or hours. For the watchdog each new copy was a strange command that had run too long. So it asked the model again and again, about 2,500 times a day on one machine. Mostly the answer was that the helper is fine. Thirteen times in a week it was wrong, and the helper was stopped, with a notice to the person that something had looked stuck.

Now the watchdog knows this helper. It must have exactly the start that Claude Code gives it, and it must hang directly under the session. A command that only mentions the same text is still checked, and so is a stuck command beside the helper.

## A cleanup test no longer lists the whole machine

One of our programs removes old work folders that nobody needs any more. Before it removes one, it asks the computer whether any running program is still working in that folder. If the computer does not answer within 15 seconds, the program leaves the folder alone. That is the safe choice.

A test checks this program with three small folders of its own. But it asked the real computer, and the real computer looks through every program that is running. When our main machine is busy, that can take longer than 15 seconds. We measured it this morning: 16 seconds, then 15, then 5.

So the test failed twice in two days although nothing was broken. The folder was kept, as it should be, but for another reason than the test expected. The second time this held up a finished group of changes.

Now the test gives the answer itself: nobody is working in these folders. That is always true, because the test has just made them. The other tests of the same program have done it this way for a long time, and they also check what happens when somebody is working there and when no answer comes.

The program is not changed. One small new check still puts the question to the real computer: is anybody working in the folder where this test itself is running? The right answer is yes. If no answer comes in time, that also counts as yes, so a busy machine cannot make this check fail.
