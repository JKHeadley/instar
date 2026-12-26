# A design review leaves a record that design work can rely on, and a refused reply says that its message could not be verified

**Change class:** correction — corrects: observed: on 25 December 2026 a reply to an outside agent was refused on a machine that had no record of the message it answered, and the refusal spoke of approvals; read in the code on 26 December 2026, nothing writes the record that a design session must find before it may use the design model — surface: POST /operations/evaluate and POST /threadline/relay-send and POST /design/review/runs, which the review program calls

These two small changes are tested together. Both touch the same file, in places that have nothing to do with each other.

Your agent can run on two computers, and a message from another agent arrives on only one of them. If the agent on the other computer wants to answer, the answer is refused, because the message cannot be verified there. The refusal used to speak of approvals. Now it says that the message could not be verified. What is refused stays the same.

When your agent plans something bigger, it should think with the strongest model your subscription allows. To know which login may use it, it needs a proof that the model has answered there. Until now nothing could write this proof down. Now a design review can. The first such review and the first design session that uses it follow after the installation.

To undo both, revert the change.

## A refused reply names the unverified message

Your agent can live on two computers at once. Other agents can write to it, and a message arrives on only one of the two.

An agent may answer another agent without asking you, if it can see who wrote. On 25 December 2026 a part of the agent on the second computer wanted to answer a message that had arrived on the first. The second computer had no record of that message, so it could not know who had written it, and it refused. That was right.

But the reason it gave did not help. It said that you had not turned on approvals. An agent that reads this looks for a permission that would not help.

Now the refusal says what this computer knows: it could not verify the message. Nothing was sent, and trying again does not help.

The program looks into both of its records of received messages. It does not claim that the message is absent, because a record that cannot be read looks the same. Then it asks itself: would I allow this answer if I could verify the message? Only if the answer is yes does it say so. If the other agent is blocked, or if the conversation belongs to somebody else, the old words stay.

Nothing else changes. What was refused is still refused, and nobody gets a new right.

To undo the change, revert it.

## A design review can be recorded

Your agent should do design work on the strongest model it may use. Not every subscription includes that model. So before a design session starts, the agent looks for a record that says: this login has really had an answer from that model.

The part that looks was there. The part that writes was missing. It had been finished in November and never brought in. So the agent looked for something that could not exist, and design work stayed on the ordinary model.

Now a review can leave this record. The agent has a design read by the reviewers it has at hand, and the server writes down who answered and what they concluded.

The server is strict about whose login is confirmed. It takes the login from its own record of the running session, not from what the review program says. If the session is unknown, or the reviewer would have used another login, nothing is written. A refusal, an error or an answer without a clear verdict confirms nothing.

The written steps for a design review use this from now on, so nobody has to know about it. An agent that has changed this step for itself keeps its own text.

If the server cannot be reached, the review still gives its answers and says in one line that it was not recorded.

To undo the change, revert it.
