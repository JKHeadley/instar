# Three small repairs

**Change class:** correction — corrects: observed: on 22 and 23 December 2026 five tool calls opened approval requests on one agent and one messaged its owner, 626 rankings of the memory list failed on one computer since 21 December, and 102 of 181 Telegram messages without an answer in seven days ended at our own 10 second limit and were not sent again — surface: tool calls that need approval, the notes added at session start, and opening a connection to Telegram

These three repairs belong to different parts of the program and share no file. They are tested together, because one long test can serve all three.

## A tool call no longer starts an approval message

Some actions I take through a connected service need your approval. Before I can send you approval cards in a chat, you accept that chat once by sending back a set sentence. Until now, any tool call that lacked an approval could start that step. You received a long sentence to copy, with no sign of what I was trying to do.

That happened for harmless things. On 22 and 23 December five calls on one agent opened such a request. Three of them only looked something up: a trust list, a schedule and the jobs of a test run. One message reached the owner. A daily limit held back the rest.

Now a tool call never starts that step. If you have not turned on approvals in the chat, the call is refused to the session that made it. The answer says that nothing was saved and that you were not contacted. The session looks for another way or goes on with other work.

If you have turned on approvals, nothing changes. Your cards arrive as before. When you ask me to request a permission, I still ask for your acceptance first. No call gains any access from this change.

## The memory picker ranks long memory lists again

An agent keeps a list of saved notes, one line for each. A new session reads only the first part of that list, about 25,000 characters. The memory picker looks at the notes after that point. It asks Jev, a small and fast model from the company TypeSafe, two questions about each note: is it about the same subject as this conversation, and is it about something specific in it? The notes with the best answers are added to the session.

The picker put all its questions into one request. The vendor accepts at most about 64,000 tokens in one request; a token is a piece of text of about four characters. Our list kept growing. With more than about 330 notes to judge, the request became too large. Since 21 December every ranking on one computer has failed, 626 in a row when they were counted: 450 were answered with an error and 176 took too long. The smaller requests remove the size problem; whether they also end the slow ones has to be seen. A failure is quiet: the session starts as usual, only without the picked notes.

Now the picker splits the notes into groups of at most 150 and sends all groups at the same moment. A group takes about 30,000 tokens, less than half of what is allowed. The answers are put together and ranked as before.

What does not change: the two questions, the way the score is calculated, how many notes are added, and how long a session start may wait. Several groups still count as one use against the daily limit. The tokens of all groups are counted.

If one group fails, the whole ranking is dropped and the session starts without picked notes, as today. If the vendor answered with an error, the log also says which error number it sent. It never holds the vendor's text or the text of a note.

To undo the change, revert it. Nothing is stored or converted.

## A Telegram message that never left is sent again

When the server sends a message to Telegram, it first opens a connection, like dialling a number. Then it sends the message and waits for "received".

If nobody picks up the phone, the message was never spoken. It is safe to call again. But if the line goes dead after we have spoken, we cannot know whether the other side heard us. Then we must not repeat it, because the person might get the message twice.

There are two clocks. One says "stop dialling after about 10 seconds". The other says "stop everything after 10 seconds". The second one always rang first. So when nobody picked up, the server only saw "everything stopped" and wrote down "may have arrived, do not repeat". The message was gone.

During the bad network of 21 and 22 December this happened to many messages, some of them replies to our owner. Many had already failed once, were rightly tried again, and were lost on that second try.

Now the dialling clock rings after 8 seconds. The server sees that nobody picked up, writes down "not sent", and tries again as it already does. When the line goes dead after speaking, nothing changes: we still do not repeat.
