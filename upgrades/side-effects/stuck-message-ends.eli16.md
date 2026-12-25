When a message reaches an agent, the agent notes it in a list and crosses it off once it has answered. If the machine goes down in between, a helper looks through the list and handles the message again. Before that it checks the conversation: was there an answer already, perhaps from another machine?

That check could not work for Telegram. The list holds one kind of number for a message, the conversation holds another kind. So the helper never found the message, said "I can't tell", and waited. It did so every few minutes, for weeks. A message that really got no answer was never handled again, and nobody heard about it.

Now the helper looks at the time instead. Is there an answer in the conversation after the message came in? Automatic notices do not count as an answer. If there is none, the message is handled again as it was always meant to be.

A message that is more than a day old is no longer handled again, because an old request may be out of date. If an answer followed, it is crossed off. If not, the sender gets one notice that names the message and asks to send it again if it is still needed. Several old messages of one conversation share one notice.
