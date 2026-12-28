# One question in Telegram gives one answer

**Change class:** correction — corrects: observed: on 28 December 2026 a test agent got a typed no and then a yes from a late tap on the same question, and after a typed answer the buttons stayed under it — surface: Telegram answer buttons

These two small changes are tested together.

You can answer a question by a button or by typing. When a tap failed and you typed “no”, an old “yes” button could still send a second, opposite answer. Now a typed answer stands, and a small message tells you so. If you wrote something else, your agent gets your words and the tap together and asks if in doubt.

When you typed an answer, it arrived, but the buttons stayed as if the question were still open. Our own check on outgoing calls refused the call that takes them away. Now the check knows this call.

To undo both, revert the change.

## A late tap no longer adds a second answer

An agent can ask a question in Telegram with answers as buttons. Sometimes a tap does not arrive, and the agent asks you to type your answer instead. You type "no". The old buttons can still be there. If you touched "yes" later, the agent got that as well and had two opposite answers.

Now the agent looks at what you typed after the question. If you typed one of the offered answers, a later tap changes nothing. A small message tells you which answer already stands, and you can still type.

If you wrote something else, such as "no, leave it", the tap is not lost. It reaches the agent together with your words, and the agent is told to go by what you mean and to ask if in doubt. This also happens when your message was about something else, because the program does not guess.

An answer that belongs to another question does not count here. To undo the change, revert it.

## A typed answer takes the buttons away

An agent can ask a question in Telegram with answers as buttons. You can tap one, or type the answer yourself. When you typed it, the answer arrived, but the buttons stayed as if the question were still open.

The cause was our own check on outgoing calls. It refuses every kind of call it has not been told about, and nobody had told it about the call that changes buttons. The refusal left only a line in the log. The answer itself was never lost, only the picture on your phone was wrong.

Now the check knows this call. It also knows a second one, which asks how many messages are waiting. A test compares all calls in the code with the list, so a new call cannot be forgotten in silence. A kind of call the check does not know is still refused.

To undo the change, revert it.
