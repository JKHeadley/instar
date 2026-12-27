# Cleaning old logs leaves databases alone, a reminder leads to its project, and a pile that stands still says so

**Change class:** correction — corrects: observed: in December 2026 the cleaner of old logs changed a database file in place, and such a change breaks a database; on 26 December 2026 the check that runs before a message is sent stopped, twice, a command that only wrote a file whose text named a message route; opening a project request without a chat link went to the full list of conversations at both phone and desktop widths; a queue with open items and no completion in a full week was called holding on 26 December 2026 — surface: the cleaner of old logs of an agent and the grounding-before-messaging hook and links from project and check-in reminders on the dashboard and the Pace card under Work, the pace page of the phone app and the reading behind both

These four small changes share no file and are tested together.

When your agent cleans its old logs, it now leaves database files alone. Before, it could write into one that lay in a folder it cleans, and break it. The same holds for other files that are not plain text. Files it leaves alone are counted with a reason, and logs are cleaned as before.

A check that protects you from careless messages also stopped your agent when it only wrote a file about messages. Now it can tell the two apart. Every message is still checked, and your agent has to start over less often.

A reminder about a project could take you to the list of all conversations. Now it opens the conversation, or the project on the work board when there is no usable chat link. A reminder to check in opens the conversation or the Check in button. You still choose whether to check in.

The Work page has a card called Pace that says for each pile of work whether it grows or shrinks. A pile where nothing was finished for a whole week looked as healthy as one where work gets done. Now the card says that it is standing still and marks it as something that needs a look.

To undo all four, revert the change.

## The cleaner of old logs leaves database files alone

Your agent keeps logs. A small cleaner goes through the old ones and changes single words in them. It writes over the old word, so the file keeps its length.

That is fine for text. It is not fine for a database. A database is a file with a strict inner order. If something is written into the middle of it, it can break.

One folder can hold files of every kind, and the cleaner took all of them. So it could write into a database too.

Now it looks first. If the name of a file says it is a database, the cleaner does not even open it. If the name says nothing, it looks at the start of the file. Text never has a zero byte there. A database has. Then the file is left alone.

The folder with files of every kind can also hold a picture or another file that is not text. There each piece must be proper text before anything in it is changed.

If the agent was stopped in the middle of a write, it finishes that write after the restart. For a database it no longer does.

A file that was left alone is counted, with the reason. So nobody believes it was cleaned.

To undo the change, revert it.

## A command that only writes a file is not taken for a message

Before an agent writes to somebody, a small check reads the message. It looks for things a person should not get, for example a claim that nobody has verified.

To find out whether a command sends a message, the check searched the command for the name of a sending address. But agents also write files with a command, and a file can be about sending messages. Then the name stands in the text of the file, and the check believed that a message was going out. The file was not written.

Now the check leaves out the text that only goes into a file and searches the rest. If the same command also sends something, that part is still there and is found. If the file is used again in the same command, for example to run it, the check does not trust it and looks at everything, as before.

To undo the change, revert it.

## Open the project or conversation that needs a reply

A reminder about a project could take you to the list of every conversation. You had to remember which project sent it and find the matching chat yourself. The reminder now opens the conversation directly when it has a usable link. Otherwise it opens the matching project on the work board. A reminder to check in opens the Chief of Staff conversation or takes you to the Check in button. You still choose whether to check in.

For example, suppose your garden project stopped after two attempts. You tap Open details. If the dashboard has the project name and its place on the board but no chat it can open, the board opens with Garden calendar expanded. You can see why work stopped without searching through unrelated projects.

Opening a reminder never approves a decision, sends a message or starts work. If the browser needs to be linked before it can show a conversation, that step still applies. The list continues to show only the requests you are allowed to see.

To undo the change, revert it.

## A pile of work that stands still says so

The Work page has a card called Pace. For each pile of work it says how much comes in and how much gets done, and whether the pile is growing or shrinking.

It compared only the size of the pile. If the pile stayed the same, it said "holding steady". But a pile can stay the same for two very different reasons: work comes in and just as much gets done, or nothing happens at all. The second one looked just as healthy as the first.

Now the card tells them apart. If work was already waiting a week ago, work is still waiting, and nothing was finished in between, it says that the pile is standing still and marks it in the colour for things that need a look.

For example, think of a tray with twelve letters. If three arrive and three are answered, the tray is fine. If nobody touches the tray for a week, there are still twelve letters in it, but it is not fine.

To undo the change, revert it.
