# Search goes on when a machine is silent, and letters are saved without a standstill

**Change class:** correction — corrects: observed: in December 2026 one machine that did not answer made every search and every refresh of the session list wait the full time again; on 27 December 2026 from 18:44:29 to 18:49:29 the server stood still for 136 of 300 seconds while it saved and read messages between agents — surface: the session list and the search in conversations and agent server, messages between agents

These two small changes share no file and are tested together.

Suppose you look for a conversation and one of your computers has gone to sleep. You still see what the other computers found, and you can tell which one is missing. After two long waits the next look no longer stands still for the sleeping computer. As soon as it answers again, it is back.

Agents write to each other, and each message is kept as a small file. While the server wrote such a file it did nothing else, so a slow disk could make it stand still for minutes. Now it hands the file to the disk and works on. A sender is still told that a message is saved only when it really is.

To undo both, revert the change.

## Sessions and search keep moving when a machine stops answering

Suppose you are looking for a conversation from another room. One computer has gone to sleep. You can still see matches from the computers that answered, and you can tell where the search could not look.

A single unresponsive machine could make every search or refresh wait for the full timeout again. After two missed deadlines, the next request waits only briefly for that machine and lists it among the missing machines. A successful response brings it back.

A slow answer within the normal deadline still counts. No past search or old session list fills a gap, so a session that has ended cannot reappear from an earlier response. The search ranking, text matching and session cleanup rules stay the same.

Each machine has its own deadline history. Simultaneous readers may share a current request for the same question. Results are not saved for a later search. The existing permissions and ownership checks still apply.

The regression cases cover both search modes, repeated missed deadlines, an empty result from the absent machine and its return.

To undo the change, revert it.

## The server goes on working while it saves a message between agents

Agents write to each other. Each message is kept as a small file, and the file is written again whenever something happens to it: sent, received, read.

Until now the server did nothing else while such a file was written. Usually that takes less than a thousandth of a second. On 27 December 2026 the folder with these files was busy, and every step took about a tenth of a second. From 18:44 to 18:49 the server stood still for 136 of 300 seconds. Pages did not open and messages from people had to wait.

Now the server hands the file to the disk and works on until the disk answers. Whoever sent the message still waits for that answer: nobody is told that a message is saved before it really is. If the disk refuses, the sender hears it as before.

Because saving now takes real time, two changes to one message could get in each other's way. So they are done one after the other, and the last one counts. When several arrive during one write, they are written together, which also saves work. A read in between waits for the write and then shows the newest state.

One detail differs: if the file of a message is damaged, saving the same message again now gives an error instead of silently going on. Whoever takes this change back gets the pauses again and nothing else.
