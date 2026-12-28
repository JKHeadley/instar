# Short message numbers, a small folder, a named computer, and a record of a run’s last text

**Change class:** correction — corrects: observed: from 24 to 27 December 2026 sessions went through the whole folder of messages between agents at least 118 times to find one message, and on 27 December 2026 from 18:44:29 to 18:49:29 the server stood still for 136 of 300 seconds while that folder was busy, which the server itself listed every 15 seconds; on 28 December 2026 the page Notifications said that some machines did not answer and gave neither their name nor a way to them; in the 30 days before 28 December 2026 one autonomous run ended at its time limit without its last text in the conversation, and no record could say why — surface: the address that gives out one message between agents, the folder with all messages between agents, the warnings on the page Notifications, the address of the page Machines, and the stop hook of the autonomous skill with its log file

These four small changes are tested together.

Agents name a message by the first eight characters of its number, but the server knew only the full one. Now it finds a message by its first eight characters. When several begin alike, it names them all and gives none.

All messages between agents lay in one folder that only grows, and the server listed it every 15 seconds. Now it remembers the unfinished ones and lists the folder once an hour. Read messages older than two days move into subfolders. Nothing is deleted, and every message is found as before.

When one of your computers does not answer, the page Notifications tells you so. Now a link with the name of the computer stands under that sentence. One tap opens what is known about it.

When an autonomous run ends, your agent says so with one last text. If such a text ever does not arrive, your agent can now look up what happened to it and why. The text itself is not kept there, and you see nothing new.

To undo all four, revert the change.

## A message between agents can be read by the first eight characters of its number

Agents write to each other, and every message has a long number. When one agent tells another about a message, it writes only the first eight characters, because the full number is hard to read.

The server could not do anything with these eight characters. It wanted the full number. So agents looked through the folder with all messages until they found the file that begins like this. That folder is very large. From 24 to 27 December 2026 this happened at least 118 times. Together with other searches it made the folder so slow on 27 December that the server stood still for 136 of 300 seconds. Pages did not open in that time.

Now the server takes the short number itself. It keeps a list of the newest messages anyway, and looks there. If exactly one message begins like this, it gives that message. If there are several, it names their full numbers and gives none of them, so nobody reads the wrong one. If there is none, it says that it cannot tell: the list holds only the newest messages, and an older one is still found by its full number.

So that agents know about it, each message ends with one line that names the address.

Nothing else changes. The same sign-in is needed as before. Whoever takes this change back gets the old behaviour, and nothing has to be repaired.

## Old read messages between agents move into subfolders

Agents write to each other, and every message is kept as a small file. All these files lay in one folder, and none ever left it once it was read.

Every 15 seconds the server looked for messages that still have to be delivered. For that it listed the whole folder, also the many messages that were read long ago. The folder only grows, so this work grew every day. On 27 December 2026 the folder was busy, and the server stood still for 136 of 300 seconds.

Two things change. First, the server now remembers which messages are not finished. It looks only at these, and lists the whole folder once an hour to be sure. In a trial with 250,000 invented messages one look took about 310 thousandths of a second before and about one after.

Second, a message that was read and then left alone for two days moves into a subfolder, named by the first two characters of its number. At most 300 move in one pass, so that nothing gets slow because of it. Nothing is deleted. A message that was not read, or that still waits for something, never moves.

Whoever asks for a message gets it as before: the server looks in the big folder first and then in the subfolder. The move is one single step on the disk. So a message is always whole and in exactly one place, also when the machine stops in the middle.

One thing to know for the way back: an older version of the program does not look into the subfolders. Whoever goes back moves the files up again, under the same names.

## The warning that a computer did not answer leads to that computer

Imagine a school trip with several small groups. One helper stands at the meeting point and collects news from every group. In the evening the helper writes on the board: some groups did not answer. Everybody who reads it asks the same thing: which ones? And where do I go to find out more?

Until now the board gave no answer. You had to walk to the other end of the building, where a list of all groups hangs, and look for the one that was missing.

Now the helper writes the name of the group under the sentence and puts an arrow beside it. Follow the arrow and you stand before the page of exactly that group: when it was last heard, and what is known about it. The arrow brings you there once. If you stay and look around, nobody pushes you back to the same page again and again.

There are two small rules. The helper writes only names of groups that are on your own list; if a group is not on it, the arrow shows only the way to the big list. And if a group has gone home in the meantime, the arrow does not lead to an empty room. The list says in one sentence that this group is no longer there.

To undo the change, revert it.

## Whether the last text of an autonomous run arrived stands in a log

Think of somebody who goes home from work and, at the door, drops a note for the family into the letter box: I'm done for today. The letter box answers each time. It says: taken, or: too thick, does not fit, or: it is stuck, perhaps it falls through later.

Until now the person had already turned around and never listened. Nearly always the note arrived. Once it did not, and at home they asked: why did you not say anything? Nobody could tell. The person was sure that the note had been dropped, and the letter box had long forgotten what it had said.

Now there is a small book beside the letter box. After each note one line goes into it: day, taken or not taken, and the reason in one word. What the note said is not written there, that is nobody else's business. The person still goes home at the same time, and no second note is written. But when somebody asks later, one look into the book is enough.

To undo the change, revert it.
