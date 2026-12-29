# A message waits while a menu is open in its session, and a person can still answer it

Your agent works in a session, a window in which text is typed. Sometimes the program in it stops and shows a menu with a question. If a message came just then, it was typed into the menu. Its words were lost, and the Enter at its end chose a row. Nobody had chosen it.

Now the agent looks at the window first. If a menu is open, the message waits in a list. The list is a file that only the account of the agent can read, so a restart loses nothing. Every two seconds the agent looks again. When the menu is gone, the oldest message goes in, then the next one.

One kind of text does not wait: what a person types in the dashboard or on the phone. It may be the answer to the menu. If it had to wait too, the menu could never close.

Claude Code closes its own questions about a command after two minutes. If a menu is still open after three minutes, the agent notes it once, with the name of the session and without a word of the message or of the menu.

For example, think of a shop with a customer at the counter who is asked "cash or card?". A letter arrives. Before, the letter was read out as if it were the answer. Now it lies on the counter until the customer has answered.

To undo the change, revert it.
