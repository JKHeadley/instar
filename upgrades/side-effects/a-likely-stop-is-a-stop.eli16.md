# A clear request to stop is acted on at once instead of being left to a backup

You can stop your agent by writing to it. For the plain word stop it needs no help. For a sentence such as Kill it, now, it asks a small model whether this is an order to stop everything.

The model answers with a number between 0 and 1. Until now the agent believed a yes only from 0.9 on. Real sentences rarely reach that, because people write in a hurry. The unsure ones went to a second model, and that one mostly gave no answer in time. Then your message was delivered like any other, and an agent in the middle of a long step read it later.

We asked the first model about thirty invented orders to stop and thirty sentences that only sound like one, three times each. The orders all came out at 0.44 or more, the others at 0.29 or less. So the line now lies between the two, at 0.4.

A wrong stop is possible. It ends the work in one conversation, the agent tells you, and you can start it again with your next message.

To undo the change, revert it.
