# Switch the engine of an own conversation, and say when nothing moves

**Change class:** correction — corrects: observed: an agent-only conversation could not switch engines until a person wrote there; the Development page says that nothing needs you and that feedback is being sorted and fixed on its own while many problems wait and no repair runs — surface: the switch of the engine or model of a conversation in which only the agent and its owner wrote and the line and the sentence of the Feedback part of the Development page

These two small changes share no file and are tested together.

An agent can have conversations of its own, in which only it and its owner write. When the engine there had no room left, the agent often could not switch it before a person wrote there. Now it can, if four things hold: nobody else ever wrote, no message of the owner waits, nobody else chose the engine, and the new one has room. If one is missing, the answer says which.

If your agent works through problem reports, the Development page now tells you when nothing is moving. The Feedback line says how many problems wait for a repair, that no repair is running, and when reports were last sorted. Before, it said that everything was being fixed on its own, even when it was not.

To undo both, revert the change.

## The agent can switch the engine of a conversation of its own

Some conversations belong to the agent alone. It uses them to work with other parts of itself, and perhaps the owner once wrote there too. When the program behind such a conversation runs short of room, the agent wants to move it to another program or another model. Until now that worked in one direction only, and only when the first program was full. In every other case the agent was refused without a word about what was missing, and somebody had to write a message into the conversation just to make the move possible.

Now one rule holds in both directions. The agent may move the conversation when only it and the owner ever wrote there, nobody else chose the program, no message of the owner waits for an answer, and the target has measured room. If one of these is missing, or the record cannot be read completely, the answer is no and names the reason. A message of the owner is never read as an order to move, and a program the owner chose stays. Nothing is moved by this change itself.

To undo the change, revert it.

## The Development page says when feedback waits and nothing moves

The Development page has a part about feedback. When agents run into problems, those problems land in a queue, and a repair part works through it.

The page was made for days when that works. It said: nothing needs you, feedback is being sorted and fixed on its own. That sentence also stood there when nobody was working on the queue at all.

Think of a bakery with a long line of people and nobody behind the counter. The sign on the door says "Open, we are serving you". Each person who reads the sign waits a little longer, and the sign never says that the baker has gone home.

Now the sign tells the truth. If problems wait and no repair is running, the page says how many wait, that no repair is running, and when reports were last sorted. As soon as a repair runs, it goes back to the ordinary sentence.

The page still says "Nothing needs you", because that is also true: nobody has to approve anything. But it no longer stops there.

To undo the change, revert it.
