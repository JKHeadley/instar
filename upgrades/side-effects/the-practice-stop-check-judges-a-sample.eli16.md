# The stop check in practice mode judges a sample instead of every turn

When your agent ends a turn, a small check asks a model: was it right to stop here, or was there work left? For now this check only practises. It writes down what it would have said and stops nothing.

To learn whether the check is any good, a sample is enough. But it judged every single turn. The more the agent worked, the more model calls went into notes that changed nothing.

Now a random draw decides. About one turn in fifty is judged and written down, together with the chance it had, so that later counts can be weighed correctly. A turn that is not drawn gets its answer at once: go on as you like, as it always was in practice mode.

One kind of turn is never left to chance. If the agent works alone on a named task and stops with work left, a notice can go out even in practice mode. Those turns are always judged.

The log says how many turns were not drawn. So a quiet day and a broken check can still be told apart.

To undo the change, revert it.
