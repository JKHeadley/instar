# The Context Budget page lets other requests through

**Change class:** correction — corrects: observed: One visit to the Context Budget page stopped the server while it read the size of every stored file. The page also warned about lost notes when only the record of the agent was missing.; The server read the records of up to fifty conversations and fifty sessions in one go for one question of the Context Budget page.; One test case ended a real terminal session and gave the guard only one more look. An unclear answer of the terminal program then failed the whole run. — surface: the Context Budget page and the recovery check and the measurements behind the Context Budget page and one test of the recovery check

These three small changes share no file and are tested together.

A librarian weighed every book in the house each time somebody asked how heavy the shelves are, and all the others had to wait. Now the weighing is done once an hour, and the answer is the last number with its time. And when only the signature in the lending book is missing, nobody says any more that the book is lost.

At the counter one customer wanted fifty parcels weighed, and the line behind stood still. Now the clerk weighs one parcel, serves the next in line, and then weighs the second. The fifty parcels weigh the same as before, and nobody waits for all of them.

A child knocks once to ask whether the room is free and hears nothing clear. The rule says: knock again. The exam allowed only one knock and failed the child for following the rule. Now the exam allows up to twelve.

To undo all three, revert the change.

## The Context Budget page no longer waits for its storage totals

When a conversation gets too long, it is shortened. The agent then gets notes on what it was working on. The Context Budget page shows whether those notes arrive and how much room the stored summaries take.

Two things were wrong. Each visit counted the size of every stored file before it answered, and the server did nothing else meanwhile. And the page said that recovery was not working as soon as one single check failed, even when the notes had arrived and only the agent's own record of it was missing.

Now the server measures the sizes in the background, a few minutes after the start and then once an hour. The page shows the last totals. Before the first measurement they are simply not there.

The page says how often notes went missing and when it last happened, for example "2 of 300 came back without all their notes. Last time: 2 h ago." A small loss stays under what needs a look for three days. When an app never got its notes back, that always comes first.

The watcher that checks long conversations now leaves a record after quiet rounds as well, so a quiet watcher can be told from a stopped one.

To undo the change, revert it.

## Other requests go on while the Context Budget page reads its records

When you open the Context Budget page, it asks the server how much each conversation uses. The server then reads many small files and a database.

Until now it did all of that in one go. Meanwhile nothing else was answered, so a message, a health check or another page had to wait until the last file was read. On a server with many stored conversations that took seconds.

The calculation is the same as before, and so are its results. It now takes a short break after each step, for example after the sizes of one conversation, and the server uses the break for whatever else is waiting. The page itself may take a moment longer.

If two people open the page at the same moment, the server calculates once and gives both the same answer. Different questions wait for each other instead of reading side by side. A finished answer is used again for thirty seconds, as before. If a calculation fails, everybody waiting for it is told, and the next visit tries again.

To undo the change, revert it.

## A test looks again when the answer is unclear

Instar sometimes shortens the memory of a long conversation. If that gets stuck halfway, the conversation is held, and a guard ends the session behind it. Only when the session is really gone is the conversation released.

To find out, the guard asks tmux, the program that runs the sessions. On a busy computer tmux can be too slow to answer. Then the guard does not guess. It keeps the conversation held and asks again some minutes later.

One test follows this way with a real session. It ended the session, let the guard look once more and expected the conversation to be released. If tmux gave no clear answer at exactly that look, the test failed, although the guard had done the right thing. On 1 January 2027 a full test run needed a second try because of this test. We think this was the reason, but the record of that run does not show what tmux answered.

Now the test lets the guard look again, as it does in real use, at most twelve times. If the conversation is never released, the test still fails. Nothing changes in the program itself.
