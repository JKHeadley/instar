# Chats of another computer open with their messages while it is away, also after a restart here

## What Changed

Chats of a computer that is away stand in the list and open with their newest messages, also after a restart of the computer that answers.

## What to Tell Your User

If your agent runs on more than one computer and one of them is asleep or offline, its Telegram chats now stay in your list and open with their latest messages. Before, they could open empty after the other computer had restarted. You do not need to do anything.

## Summary of New Capabilities

- A computer of your agent that answers for the others keeps a copy of the newest messages of their Telegram chats. When one of the others is away, its chats stand in the list and open with their messages, also if the answering computer has started again in the meantime. The copies are taken ahead of time where the connection for phones is switched on; elsewhere a chat is kept once somebody has opened it.

## Evidence

A trial on 31 December 2026 with two pairs of real servers in a closed network, one pair with the change and one without, and only invented chats. One server of each pair was cut off and the other started again. Then four chats were opened, five openings in all. Without the change 0 messages came each time; with it all came, 30 of 30, 31 of 31, 50 of 50 and 100 of 100, in order, none twice, in about half a second. One of the messages had been written shortly before the cut. Cost: fourteen chats were copied in 238 seconds and took 203,761 bytes. In five and a half quiet minutes the pair with the change sent no more over the network than the one without. Not measured: many hundred chats, and a real outage. With real servers on one machine: after a restart the chats of a silent computer stand in the list once each and open with their messages; the opened chat still names that computer as missing, and its own page takes over when it answers again; a reader sees no chat that the same reader could not see before; a computer that refuses, or holds nothing any more, leaves no copy, of the chat and of the list, and an answer to an older question that comes in late does not bring one back; what a computer takes back while another one still answers is not shown, and that computer is named as missing; a short page is not kept. Alone: the files are readable by the owner of the computer only, a broken file costs the copy and nothing else, the oldest goes first, what a write that was cut off left is cleared at the start, a folder that stood open to others is closed, and other files in the folder stay. The folder is in no backup and not in Git. The cases that show the change fail without it. Beside them stands the trial measured above.
