# A waiting person hears what happens, no false merge stop shows, files open once

**Change class:** correction — corrects: observed: the server stood still while it opened the same small files hundreds of times in a row; on 29 December 2026 the check on a working session got an empty answer and took a normal footer line for idleness, so it ended itself without a word while a person waited; right after a change of lead the Needs-you list showed “Automatic merging is stopped” although nobody had stopped it — surface: every answer of the server while quotes are read or the list of jobs is made and the progress lines in a chat while a person waits for an answer and the row about merging in the Needs-you list

These three small changes share no file and are tested together.

The agent opened the same small files again and again: the keys to the wording of your requests and the descriptions of its regular jobs. While the disk was busy, answers came late because of it. Now it remembers what it has read and only looks whether the file is still the same. When it records a deletion, it checks that record before it uses the quote again.

When you ask your agent something and the answer takes long, it tells you after two, five and ten minutes what has happened since your question, and says plainly when the work stands still. These lines existed, but the check behind them ended itself after the first look. At night it is quiet when your question is older than two hours. The answer ends it.

If you run your agent on several machines, the list of things that need you could say for a moment that automatic merging is stopped when another machine took over, although nobody had stopped it. It now says so only if the question is still open after ten minutes. A stop you set yourself shows at once.

To undo all three, revert the change.

## Unchanged key and job files are not opened again

The agent keeps the wording of your requests locked away. Every message has a small key of its own. Whenever a quote was needed, the agent opened the key file again, even if it had done so a second before. It did the same with the small files that describe its regular jobs.

One such file is nothing. But often hundreds of them came in a row, and while the disk was busy the whole agent stood still meanwhile. You notice that as an answer that comes late.

Now the agent remembers what it has read. Before it uses it, it takes a quick look at the file: is it still the same? Only when something changed does it open the file again.

One thing matters more than speed. If you delete a conversation, its keys are destroyed, and nothing may bring them back. That is why every deleted message now gets a small mark of its own. The agent looks for this mark before it uses a key. If you have several computers, the others carry out the deletion when they receive it, as before. And if the agent cannot read for a moment what was deleted, it keeps everything locked until it can.

## A person who waits is told again what has happened meanwhile

Imagine you ask a friend in the next room to look something up for you. You wait. After two minutes a neighbour who can see into the room tells you: your friend is reading the second book now. After five minutes: your friend has found the page and is writing it down. That is pleasant. You know that you were not forgotten.

This is how it was meant for your agent. A small watcher in the program looks at the working session while you wait and tells you what has happened.

But the watcher had two faults. It knocked at the door in a way that nobody answered, so it heard nothing at all. And at the bottom of the screen there is a line that is always there. The watcher took that line for a sign that nobody was working. So it went home after the first look, and it told nobody that it had gone.

Now it knocks correctly, and it knows that line. It looks after two minutes and after five, then every five minutes, and after half an hour every thirty minutes.

It has a few rules. It tells you only what is new since your question, and it never says the same sentence twice. If the work stands still, it says so once and calls for help. If it cannot see anything, it says that once too, and does not guess. At night it is quiet when your question is older than two hours, and it speaks again at eight. When the answer comes, it stops, even if it was just about to speak.

A short "I am on it" is not an answer, so the watcher goes on after that. If the program is started again in between, the watcher finds your open question again.

To undo the change, revert it.

## No false entry about a merge stop when another machine takes the lead

A hotel has two porters. One is on duty, and a red lamp in the owner’s office means: “The front door is locked, please come.”

At the change of shift the new porter does not know at once whether the door was locked on purpose. They read the book of the first porter. That takes a moment, and in that moment nobody goes through the door, which is right. But the red lamp in the office went on as well. The owner looked up, and the lamp was already off again.

After a few such evenings an owner stops looking at the lamp.

Now the new porter gets ten minutes to read the book before the lamp goes on. The door stays closed meanwhile, exactly as before. If the book cannot be read, the lamp goes on after ten minutes, because then only the owner knows the answer. The ten minutes begin with the change of shift. Trying the book a second time does not begin them again.

And if the book says that the door was locked on purpose, or if somebody pulled the alarm, the lamp goes on at once.

To undo the change, revert it.
