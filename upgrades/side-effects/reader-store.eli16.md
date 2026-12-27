# A message that waits for a Codex conversation is not lost and not called delivered

Some conversations of an agent run on Codex. When such a conversation is busy, a message to it has to wait in a line until it can be typed. A part of the server, the reader, looks every few seconds whether the line can move.

On 27 December this reader was switched on for the main machine, and three things went wrong together.

First, the reader was slow. Before each look it read a table full of finished records, most of them three weeks old. Each look has a strict time limit, and most looks used it up with reading old records. The store has a clean-up for exactly these records, but no part of the server ever called it. Now the server calls it when it starts and then once an hour. On a copy of the real store a look now needs less than a thousandth of a second for these questions, where it needed 74 before, and sometimes 744.

Second, the waiting messages were lost. After three minutes the reader was switched off again. Switching off closed everything that waited. That rule was made for messages that had been lying there for weeks, but it also hit messages that had waited only for minutes. Now a message of the last fifteen minutes stays in line and is typed after the start, in the right order and only once. An older one is closed: it is marked as failed with the reason, and a person who sent it gets one line.

Third, the senders had been told "delivered", although nothing had been typed. Now they are told "queued". Nothing notes the very moment of typing; the answer changes to "read" when a later check finds the message in the conversation, some minutes after it was typed. Inside the server the old state stays, because other parts rely on it and would otherwise type a message twice.

If the server stops in the very moment when it types such a message, it does not try again, because nobody could say whether the message arrived. It reports the case instead.

The removed records are only finished ones; the last twenty of each conversation stay for a day. There is no new setting. To undo the change, revert it.
