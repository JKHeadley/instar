# The stop check asks a model only when somebody could hear the answer

When a session finishes a turn, Instar checks whether it stopped too early, for example in the middle of a plan. For that it asks a model.

In the ordinary mode the check only watches. It cannot keep the session going. The one thing it can do with the answer is send a short notice, and that notice exists for one case: a background run with a name, in a Telegram conversation, that nobody is watching.

Most turns are not like that. Somebody writes, the session answers, and is done. No notice can follow. The model was asked all the same, and the session waited for the answer before the turn was over. In our measurement that took between five and twelve seconds, every time, for an answer that nobody would ever see.

Now the check first asks the notice itself: could you tell somebody? If the answer is no, no model is asked and the turn ends at once. It is the same rule that the notice uses when it really speaks, so the two cannot drift apart.

When something is unclear, the model is asked as before. That is so if the note about a background run is there but cannot be read, or if the notice fails to answer.

Some installations collect these answers on purpose, to learn when a session hands work back too early. There the turn never waited for the model, and there nothing changes. The strict mode, in which the check may keep a session going, is not touched either.

A stop that was not checked is counted as not asked. It is never shown as checked and fine.

To undo the change, revert it.
