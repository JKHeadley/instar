# A lost leader is reported, and an unchanged folder is not forced to disk again

**Change class:** correction — corrects: observed: on 2026-12-24 at 18:12 a power cut took down both machines that may lead, the others were running and saw it, and nobody was told — surface: the message in the lifeline topic

These two small changes share no file and are tested together.

An agent can run on several computers. One of them leads: it reads the messages and answers. If another one goes silent, the leader says so. But who says it when the leader itself is gone? Until now nobody did. One evening the power failed, and the leader and its stand-in went out together. The other computers were running and saw it within seconds, and they kept quiet, because reporting was not their task. Now a computer that only watches can write one message after five minutes, and one more when somebody leads again. It does not take the lead. The function is switched off until somebody wants it.

The second change is about the disk. A computer keeps what it writes in fast memory for a moment, and for important things a program can say: write this down now, and wait. That is safe but slow, and the server can do nothing else meanwhile. The shared record of conversations did this for its folders at every small write, also for folders in which nothing had changed. Now a new folder is always written down at once, a changed one again, and an unchanged one is left alone. After a restart every folder is done once.

## A machine that only watches reports a lost leader

Change class: correction — corrects: observed: on 2026-12-24 at 18:12 a power cut took down both machines that may lead, the others were running and saw it, and nobody was told — surface: the message in the lifeline topic

Picture a night watch with four people. One of them is the leader, and the leader is the one who rings the bell when somebody is missing. That works well until the leader is the one who is missing.

This happened on 24 December. The power went out where the leader and the deputy were. The others were awake, noticed the silence and did nothing, because ringing the bell was not their job.

Now one of the others may do it. Whoever is only watching looks at the list of who answers, four times a minute, which it keeps anyway. If the leader has not answered for five minutes, it sends you one message with the names of the missing. When the leader answers again, or somebody else has taken over, it sends one more. That is all: two messages for one outage, however long it lasts.

A restart takes about a minute, so it does not cause a message. And what if the watcher's own line is broken? Then Telegram usually does not answer either, and nothing is sent. If only the line to the others is broken, the message is still true, because it says what this machine sees: "has not answered me".

The report is off until it is switched on for a machine. To undo the change, switch it off or revert it.

## A folder that did not change is not forced to disk again

An agent that runs on several computers keeps a shared record of its conversations. Each computer stores its part in small files.

A computer does not write a file to the disk at once. It keeps it in fast memory for a moment, and if the power fails just then, the file is gone. For important files a program can say: write this down now, and wait until it is done. That is safe, but slow, and while it waits the server does nothing else.

The same is needed for a new folder. The shared record did it at every small write for every folder on the way, also for folders that had been there for weeks and in which nothing had changed. On one evening that was 96 to 171 times in five minutes, and the server stood still for up to 4.2 seconds of them.

Now the server remembers which folders it has already written down. A new folder is always written down. A folder that has changed is written down again. One that has not changed is left alone. If writing it down fails, the server does not remember it and tries again the next time. After a restart it remembers nothing and does each folder once.

The files in these folders have worked this way for weeks. Only the folders were left.
