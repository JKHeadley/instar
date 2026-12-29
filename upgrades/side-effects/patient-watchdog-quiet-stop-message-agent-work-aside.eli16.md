# Waiting commands go on, settings sync when due, stop notices come by day, agent chats apart

**Change class:** correction — corrects: observed: the watchdog could interrupt a healthy command that was waiting for the output of a slower program, in December 2026 the machines of one agent asked each other for all conversation settings about twice a minute instead of every ten minutes, on 28 December 2026 a read of the program after a trial showed that the message about a stopped run left at any hour with sound, and routine conversations between agents made it harder to find a project or a question in the chat list — surface: commands that pass output to one another, the copy of settings on each machine, the message about a stopped run, and the browser chat list

These four small changes are tested together.

When one program is still working, the next one can wait a long time for its output. Your agent has a watchdog that ends commands that hang. It now looks first whether somebody is still going to write, and leaves such a command alone.

If your agent runs on several computers, each one keeps a copy of the settings of your conversations. They asked each other for these far too often. Now they ask every ten minutes, and at once when a computer was really away.

Your agent can work on a long task for hours and tells you once when it stops and does not start again. That message could come in the middle of the night, or right after you had ended the task yourself. Now it waits until eight, and stays away when it was you.

The conversations your agents use to get work done could fill your chat list. Now they stand together at the end under Agent work, with a number for what is unread. One tap opens the group.

To undo all four, revert the change.

## A command that waits for a slower program is left alone

When one program is still producing output, the next program can spend a long time waiting for it. The watchdog now checks whether the pipe still has a writer before interrupting the waiting program. You do not need to change any settings.

A search at the front of a pipeline can still be interrupted if it has no file to read and is waiting on an idle socket. The program behind it can wait safely while the search runs. The watchdog checks the pipe again before taking a stronger step.

A writer outside the session counts only up to the configured ceiling, normally thirty minutes. A writer in the session still counts after that. The two reads share ten seconds. Later sessions in the same round can wait for the scan. Rounds cannot overlap. Named pipes and writers connected only through standard error are outside this check. A missing tool or timeout leaves the existing decision in place.

To undo the change, revert it.

## Machines ask each other for settings only when it is due

Imagine a few friends who each keep a small notebook with the habits of the others, in case one of them falls ill. They agreed to compare notebooks every ten minutes, and right away when somebody comes home from a trip.\n\nBut one of them misunderstood. Each time that friend saw another one in the garden, the thought was: ah, home from the trip! And so the whole notebook was read out again, twice a minute, all day long, although nobody had been away.\n\nNow this friend remembers one more thing: did you answer me last time? If yes, seeing you in the garden is no reason to ask, and the next comparison comes in ten minutes. If you did not answer last time, you were probably away, and the question comes at once, but only one time.\n\nThe notebooks stay just as complete. Only the endless reading out has stopped, and the garden is quiet again.

To undo the change, revert it.

## The message about a stopped run waits until morning

Imagine a night watch in a workshop. When a machine stops and cannot be started again, the watch rings the owner once and says so. That is good, by day.\n\nBut the watch also rang at three in the morning, although the owner could do nothing about it before breakfast. And when the owner had switched a machine off with their own hand, the watch rang ten minutes later and reported that a machine had stopped.\n\nNow the watch looks at the clock. Between nine in the evening and eight in the morning it makes a note and waits. At eight it looks once more: did the machine stay down? Then it rings, once. If the machine runs again, there is nothing to say.\n\nAnd it looks at who pressed the switch. If it was a person, the matter is closed without a word.

To undo the change, revert it.

## Agent work stands together at the end of Chats

When you have several projects, the conversations your agent uses to get work done can fill the chat list. You can now open Agent work at the end of the list to see them together. The group shows how many conversations it holds and how many messages are unread.

For example, a chat used to check a repair can sit in Agent work while the project itself stays near your other conversations. Expand the group to open the original chat. You can still find it in search. When you write there, the chat returns to the regular list on the next refresh that sees your message.

A chat with a known question for you stays in view. So do pinned conversations and projects from the Work page. If the agent cannot tell which project a conversation belongs to, it leaves the parent unknown. Grouping changes where a conversation appears. It does not delete messages or give another person access to them.

To undo the change, revert it.
