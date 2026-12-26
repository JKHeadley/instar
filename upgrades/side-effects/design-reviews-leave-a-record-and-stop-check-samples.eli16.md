# A design review leaves a record that design work can rely on, and the practice stop check asks a model about one turn in fifty

**Change class:** correction — corrects: observed: read in the code on 26 December 2026, nothing writes the record that a design session must find before it may use the design model; on 25 December 2026, in the seven days before, the stop check in practice mode asked a model at every turn end, and not one of these answers led to a notice — surface: POST /design/review/runs, which the review program calls and the stop check in practice mode

These two small changes are tested together. Both touch the same file, in places that have nothing to do with each other.

When your agent plans something bigger, it should think with the strongest model your subscription allows. To know which login may use it, it needs a proof that the model has answered there. Until now nothing could write this proof down. Now a design review can. The first such review and the first design session that uses it follow after the installation.

Your agent has a check that looks at the moment it stops working and asks whether something was left undone. For now it only takes notes and stops nothing. Until now it asked a model about every stop; now it asks about one in fifty, picked at random. If your agent works alone on a named task, every stop is still checked.

To undo both, revert the change.

## A design review can be recorded

Your agent should do design work on the strongest model it may use. Not every subscription includes that model. So before a design session starts, the agent looks for a record that says: this login has really had an answer from that model.

The part that looks was there. The part that writes was missing. It had been finished in November and never brought in. So the agent looked for something that could not exist, and design work stayed on the ordinary model.

Now a review can leave this record. The agent has a design read by the reviewers it has at hand, and the server writes down who answered and what they concluded.

The server is strict about whose login is confirmed. It takes the login from its own record of the running session, not from what the review program says. If the session is unknown, or the reviewer would have used another login, nothing is written. A refusal, an error or an answer without a clear verdict confirms nothing.

The written steps for a design review use this from now on, so nobody has to know about it. An agent that has changed this step for itself keeps its own text.

If the server cannot be reached, the review still gives its answers and says in one line that it was not recorded.

To undo the change, revert it.

## The practice stop check judges a sample

When your agent ends a turn, a small check asks a model: was it right to stop here, or was there work left? For now this check only practises. It writes down what it would have said and stops nothing.

To learn whether the check is any good, a sample is enough. But it judged every single turn. The more the agent worked, the more model calls went into notes that changed nothing.

Now a random draw decides. About one turn in fifty is judged and written down, together with the chance it had, so that later counts can be weighed correctly. A turn that is not drawn gets its answer at once: go on as you like, as it always was in practice mode.

One kind of turn is never left to chance. If the agent works alone on a named task and stops with work left, a notice can go out even in practice mode. Those turns are always judged.

The log says how many turns were not drawn. So a quiet day and a broken check can still be told apart.

To undo the change, revert it.
