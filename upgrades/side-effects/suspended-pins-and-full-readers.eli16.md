# A suspended pin keeps no conversation down, and the source readers read everything

**Change class:** correction — corrects: observed: on 26 and 27 December 2026 the restart of a working conversation was refused twice because of a pin that had been suspended since November; on 26 December 2026 the source had grown to 62.65 MiB, and three readers stop without a word at 64 MiB; on 26 December 2026 a finished change was refused because one new import had moved a note in the server file out of the part a check reads — surface: a conversation after a restart of your computer and the reports on which rules are guarded and the check that a file names the rule that governs it

These three small changes are tested together.

You can pin a conversation to one of your computers. When that computer goes away, another one takes over and the pin is put to sleep. After a restart one such conversation stayed silent, because the sleeping pin was counted as if it were awake. Now it starts again by itself.

Some checks look through the whole program for the names of its guards. They stopped without a word at a certain size, and the program would have reached it in January. Now they read much further, and say so if they ever have to stop.

A comment in the file that starts the server moved to the top, because every new line above it pushed it out of the part a check reads. Nothing works differently.

To undo all three, revert the change.

## A stopped conversation with a suspended pin starts again by itself

You can use your agent on several computers and pin a conversation to one of them. If that computer goes away, another one takes the conversation over. The pin is not thrown away, it is put to sleep, so that nobody drags the conversation back to a computer that does not answer.

Now the second computer restarts. A helper goes through all conversations and starts them again. For each it asks: does somebody else own it, or is it pinned somewhere else? For most of them the answer was fine, because this computer was written down as the owner. But one conversation had lost its owner. Then only the pin was left, and the helper did not notice that it was asleep. It said no, in the name of a computer that had been away for weeks, and it would have said no every time.

Now the helper looks whether the pin is asleep. If it is, it does not count, and the conversation starts here.

What stays: if another computer owns the conversation, or a pin is awake, nothing is started here. If you pin the conversation anew, that pin is awake and counts again.

To undo the change, revert it. Nothing is stored differently.

## The readers of the source read all of it again

Some of our checks ask a simple question: does this guard really exist in our program? To answer it, they read through all of our source files and look for the name.

They had a limit. After about 64 million characters they stopped reading. They did not say so. They just answered with what they had seen until then.

For a long time that was far away. But our program has grown, and on 26 December it stood just below the limit. A few days later the last folders would have been left out. A guard that is named only there would have looked as if it did not exist. Then a check could refuse a perfectly good change, and nobody would have understood why.

Now the limit is four times as high. It is still there, so that a gigantic folder cannot keep the check busy for minutes. And if it is ever reached, the check says so in one line, with the name of the file where it stopped.

Three programs had the same limit, so all three are changed together. A small test checks two of them with a tiny limit: they warn once when something was left unread, and they stay quiet when the name was already found.

## The note on protected folders stands at the top of the server file

Some files of this project are governed by a written rule. To make sure nobody forgets it, such a file must name its rule near the top, and a small check looks for that note.

The check reads only the beginning of the file, because that is where such a note belongs. In the file that starts the server the note stood behind a long list of imports. Each new import pushed it a little further down.

On 26 December 2026 it went over the edge. A finished change was refused, although it had nothing to do with that rule. It had only added one line at the top.

Moving the limit would only have moved the problem. So the note now stands where it belongs, as the very first thing in the file. New imports come after it and can no longer push it away.

Nothing else changes. The words of the note are the same, the check is the same, and the server does exactly what it did before. It is a small change, and it saves the next person an hour of looking for a fault that is not in their work.

To undo the change, revert it.
