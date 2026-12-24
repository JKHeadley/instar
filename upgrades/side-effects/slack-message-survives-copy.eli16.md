# A Slack message is no longer lost when its search copy cannot be saved

When somebody writes to an Instar agent in Slack, the computer does two things with the message. It hands the message to the agent, which answers. If the store for searchable conversations is on, it also saves a copy in a small database, so that the message can be found again later.

The copy comes first. If saving it failed, because the disk was full or the database was locked, the error was not caught. It stopped everything that came after it, and that included handing the message to the agent. The person got no answer, and nothing told them why. The same happened with a shared file.

There was a second case. When the agent answers in Slack, the answer is sent first and the copy is saved afterwards. If that copy failed, the computer said "server error" although Slack already had the answer. A program that hears "server error" may try again. If it does not say that it is the same answer, the answer appears twice.

Now a failed copy is only a failed copy. The error is caught and written down, and the message goes on to the agent as usual. A sent answer is reported as sent. What is lost is that this one message may be missing from the search, and that small steps after the copy are skipped for it, such as ending the "still working" notice. For a message that comes in, the computer says so in its list of things that do not work fully. For an answer it only writes a line in its log.

Telegram already works this way. Slack had the same protection in one of its three places, and now it has it in all of them. There is no new setting, and nothing is stored differently. To undo the change, revert it.

The idea and the first version of the repair are from pull request #3263. This version is smaller and fits today's code.
