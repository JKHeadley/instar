# A backup no longer takes away the locks on the databases the server has open

An agent keeps part of what it knows in small databases. While it runs, it has them open, and a lock on each file tells every other program: somebody is working here.

Every hour the agent makes a backup. It copied those files itself. macOS and Linux have an old rule that few people know: when a program opens a file a second time, for example to copy it, and closes it again, all its locks on that file are gone, also the ones from the first time. So after every backup the databases looked as if nobody was using them.

Usually nothing follows. But if another program then opens the database, even only to read, it believes it is alone and tidies up: it cuts or removes files the agent is still using. On 27 December 2026 at 18:55 the agent crashed that way and was gone for 45 seconds. In a trial something quieter happened too: what the agent wrote next was lost.

Now a separate small program makes the copy. When it closes the files, only its own locks go, and the agent keeps its own. The backup holds the same files as before and is restored in the same way. If a copy fails, the backup counts as failed; the agent does not fall back to copying the file itself.

The copy takes a few hundredths of a second longer, once an hour. Whoever takes this change back gets the danger of a crash after each backup again and nothing else.