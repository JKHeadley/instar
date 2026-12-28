# Message lists from the index, a run asks for one thing, helper conversations stay quiet

**Change class:** correction — corrects: observed: the lists of messages went through the whole store, a run sent lists of file names and was judged by an old goal, and helper sessions posted progress lines nobody had asked for — surface: the lists of messages between agents and the messages of autonomous runs and of helper sessions

These three small changes are tested together.

A long piece of work used to end with a list of file names and the request to approve them. Now it asks for the one thing it needs, in one message. If the person wants something else than at the beginning and says so, the work is judged by the new goal.

Some sessions only build something for another session, and each has a conversation of its own. They posted every step there. Now such a conversation can be put on a list, and then the session writes there only when a person writes to it.

Agents write to each other, and each message is a small file. To show a list the server used to go through all of them. Now it reads a short index and opens only the messages of the page, and the answer says how far back it reaches.

To undo all three, revert the change.

## A run asks for one clear thing and follows a changed goal

Think of somebody who paints your house while you are away. In the evening you do not get a call but a list: forty labels of paint pots, most of them left in the cellar by the people before. Under it stands: please approve. You cannot say yes and you cannot say no, because you do not know the pots.

A day later you call and say: leave the kitchen, paint the hall instead. The painter does it. But the person who checks the work still holds the first note, sees that the kitchen is not painted and does not let the painter go home.

Both are put right. The labels stay in the workshop. Whoever checks looks only at pots that were opened since the work began. If the painter really needs you, you get one question that you can answer, for example which colour the hall should have, with the picture to look at.

And when you change your mind, your own words are written on the note, next to what stood there before. The checker sees both. The painter cannot write a new note alone, because only a message that really came from you counts. If you said nothing more than yes, the old note still counts.

How long the painter may stay does not change by it, and a stop is a stop.

To undo the change, revert it.

## A helper session writes in its conversation only to answer a person

Think of a workshop with a front room where customers sit, and small rooms at the back where helpers saw and glue. Every room has a loudspeaker to the customer's home, because the same sign hangs on every door: whatever you do, say it aloud.

So the customer hears all day from the back rooms: glue is drying, second board is cut, now the third. They never asked for it and do not know who is speaking. One evening they ask: what are these two rooms for?

Now the back rooms get another sign. It says: speak here only when the customer calls you. When something is finished, or when you are stuck, go to the front desk and say it there. The front desk tells the customer in one sentence what they will notice.

A customer who calls a back room still gets an answer from that room, at once. And the rooms without the new sign go on as before, because nobody guesses which room is a back room: there is a list at the front desk.

To undo the change, revert it.

## The lists of messages between agents come from the index

Agents write to each other, and every message is kept as a small file. All these files lie in one folder, and there are very many.

There are three questions about them: what came in, what went out, and how many there were. For each of these the server went through the whole folder. For the numbers it even opened every single file. On 27 December 2026 the messages between agents stood still for about 20 minutes, and such questions made the server work even more. They had to be forbidden until this repair.

The server already writes a small index: one line for each message, with its number, who wrote to whom, and when. Nothing in the program read it until now. Now the three answers come from there. The server picks the newest lines that fit and opens only those messages that belong on the page.

The numbers also count conversations and ended messages. On a busy machine that stopped the server for several seconds the first time. Now it runs beside the other work.

In a trial with an index of 30,000 lines a page of 200 messages took less than half a second, and the numbers a tenth of a second.

One thing changes for the reader. The index does not reach back for ever: when it gets too big, its older half goes. So the lists and the numbers show the newer messages, and the answer says since when. No message is deleted, and an older one can still be read by its number.
