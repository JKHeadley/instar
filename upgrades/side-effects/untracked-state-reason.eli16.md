# A project without a done list says what its state rests on

The Work page lists all projects and says how each one stands. For some projects there is a done list, and an agent checks it. Other projects are only on record: they have a name and a conversation, but nobody wrote down when they are done.

For those, the state can only be read from the conversation. If somebody wrote there lately, the project counts as moving. If not, it counts as quiet. That is a fair guess, but it is a guess.

The server can say so in one sentence: "Goes by the last message in its conversation; no done list is checked." Until now the page threw that sentence away. It showed a reason only when a state was not known. So "Moving" looked the same for a project that had been checked and for one where somebody had just written something.

Now the sentence stands in the opened row, right under the state. The closed row stays as short as it is. A project with a done list shows nothing new, because its list says how far it is.

If the server sends no reason, nothing is shown. So this change alone changes no row today; it makes sure that the sentence is seen as soon as it is sent.

To undo the change, revert it.
