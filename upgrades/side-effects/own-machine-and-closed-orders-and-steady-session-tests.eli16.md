# An agent may restart its own machine, an order closes with its result, and session tests keep tmux

**Change class:** capability — ladder: not applicable: one optional field on a letter between sessions of one agent starts the closing that existed before, a letter without it behaves as today, and a revert takes it away

These three small changes share no file and are tested together.

If you have given your agent a computer of its own, it no longer asks you before every restart. It lets the sessions and other agents there save, restarts, and tells you after. A computer you work on restarts only when you tap, as before.

When one part of your agent finishes work that another part asked for, its answer now also closes the entry in the list of open work. Before, that took a second step that was often forgotten. A question about the work closes nothing.

tmux, the program that holds the sessions of the agent, shuts down when its last session ends, and a start in that moment is refused. The agent tells tmux to stay, but some tests did not. Thirteen test files now get their own tmux that stays until they are finished.

To undo all three, revert the change.

## An agent may restart a machine its operator has given it

Some people give their agent a computer of its own, for example an old one for tests. Sometimes it has to be restarted, for an update or because it hangs.

Until now the instructions said that an agent never restarts a machine itself. So it asked, even when the person had already said "restart it when it needs one". It is like a house sitter who has the key and still calls you before opening a window.

Now the rule asks one question first: whose machine is it? The agent restarts its own machine when the work needs it. First it looks whether the machine would come back by itself: a computer with a locked disk waits for a password, and nobody might be there. Then it tells the sessions and other agents there, so that they can save their place. If the machine is going to restart by itself in time, the agent leaves it to that. Afterwards it tells the person.

A computer a person works on is different. An unsaved letter could be lost. It restarts only when that person taps. If the agent does not know whose machine it is, it treats it like that. A time you have ruled out still counts, and a computer of somebody else never counts as given.

To undo the change, revert it.

## An order between sessions closes with the letter that brings its result

Your agent often works in several conversations at once. One of them can give another an order: do this by that day. The server keeps a list of these orders, so that nothing is forgotten.

The list had a weak spot. When the work was done, the answer went back as a letter, but the order stayed open until somebody made a second, separate call. Most of the time nobody did. After a while nearly everything in the list looked open, and the few orders that really were open could not be found.

Now the letter with the result can close the order itself. Whoever sends it names the number of the order in a field of its own. When the letter has arrived, the server closes the order and writes down which letter was the proof.

It stays careful. A letter that only mentions the number closes nothing, because it may be a question. Only the one who owes the order can close it this way, and only with a letter to the one who gave it. If something does not fit, the letter is still sent, and the answer says in one sentence why the order is open.

Nothing closes because it is old.

To undo the change, revert it.

## Tests that start sessions keep their tmux server

The agent runs its work in sessions, and a program called tmux holds these sessions. tmux has a habit: when its last session ends, it shuts itself down. If a new session is asked for in exactly that moment, tmux refuses, because it is already on its way out.

For the agent itself this is solved. Before every start it tells tmux to stay, even when no session is left. Our tests switch that step off, because most of them use a stand-in for tmux. A few tests, however, start real sessions, and they had the gap.

On 27 December one of them met it. The test ended all sessions and started a job at once. The start failed, and the run for a completely different change was red. The report only said that something was false which should have been true, so finding the reason took a search.

In December a helper was already built for this. It gives a test file its own tmux, which stays until the file is finished. Four files used it. Now thirteen more files that start real sessions one after the other use it too, each with one line. The test that failed also says why a start failed, if that ever happens again.

We measured both ways: 3 of 1,280 starts were refused when tmux may shut down, none of 2,640 when it is told to stay. The agent itself does not change.
