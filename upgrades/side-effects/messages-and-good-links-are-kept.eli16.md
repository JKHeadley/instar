# Messages around a move and good links are kept

**Change class:** correction — corrects: observed: on 25 December 2026, in two test moves of a Codex conversation, six test messages sent within seconds of the move were never typed; a report of 24 December 2026 that the shipped instruction for a regular check tells an agent to remove links between conversations and projects whose folder is missing on the machine it runs on; the public pages listed four parts as "written, not connected yet" that no program file ever loaded — surface: a message written while a conversation moves to another machine and the instruction of the check for links between conversations and projects and the public pages about what the program does

These three small changes share no file and are tested together.

An agent can run on several machines, and a conversation can move from one to another. In two test moves with Codex, a coding agent, six messages written during the move were lost. Some reached the new machine before its window was ready and were refused after "accepted". One stayed behind on the old machine. Now a message for a window that is just starting waits its turn, and a move that cannot take the waiting messages along is answered with "try again".

If your agent runs on several machines, a regular check could have led it to remove the link between a conversation and its project, only because the project folder is on another machine. The instruction now says: report it and ask that machine. Lines you have changed yourself stay as they are.

Between March and May four helpers were written and never switched on: one to keep the files for different AI engines the same, one to suggest recipes for unknown failures, one to choose a leading computer for repairs, one to keep the Slack connection open while the server is down. Nothing starts them, so they are removed with the tests that only tested them. Nothing you can see changes.

To undo all three, revert the change.

## A message sent around a move is not lost

An agent can run on several machines, and a conversation can move from one to another. Messages that are still open move along.

With Codex, a coding agent, each message is typed into its window. A small list on each machine says which message is waiting, which is being answered and which is done.

In two test moves we wrote messages without a pause, before, during and after the move. Six of them were lost, in two ways.

The first way: the new machine had only just started its Codex window. A message came in, the machine said "accepted", and then it found that the window was not ready to be checked yet. It refused the message, and nobody tried again. Five messages went that way.

The second way: a move is refused while a message still waits to be typed. That is right, and the answer is "try again". But when somebody tried again a few seconds later, the new machine had not heard yet how things stood and refused to take over the waiting messages. The conversation moved all the same. One waiting message stayed on the old machine, where nobody was looking any more.

The change closes both. A message for a window that is just starting now waits in the list, like a message for a busy window, and is typed once after the first one. And if the new machine does not take over the waiting messages, the move does not happen: the answer is "try again", the conversation stays whole where it is, and nothing is lost.

If a window has neither a first message to come nor one typed, the message is still refused, so that the sender keeps it. That was right before and stays.

Today both losses can only happen in our test setup, because the part of Instar that watches Codex's answers is not switched on for daily use. With that part off, all 12 messages we sent right after two moves arrived.

One thing stays for the next change: a refused move can leave a copy of the waiting message on the other machine. Until that is repaired, another move may have to wait until the message is answered.

Two small rules go with it. If nothing is waiting, the machines do not exchange a list at all, so a move never fails over an empty one. And a machine types a waiting message only if it is the owner of the conversation, so a copy left by a called-off move is never typed there.

There is no new setting. To undo the change, revert it.

## A folder missing here is no reason to remove a link

Your agent links conversations with projects. If you write about a project, it knows in which folder the work is.

A regular check looks whether these links are in order. Its instruction said: see whether the folder exists on the disk. And at the end: repair what you can, for example remove broken links.

With one machine that is fine. With two it is not. If the project lies on the Studio and the check runs on the laptop, the laptop does not find the folder. It looks as if the link were broken. It is not; the folder is only somewhere else.

It is like striking a friend out of the address book because nobody of that name lives in your own house.

Two lines of the instruction are new. If a folder is missing here, the agent reports it and asks the machine that runs the conversation. And it never removes a link only because the folder is missing on this machine.

Agents that already exist get the two lines with the update. If you have changed a line yourself, it stays as you wrote it.

We have not seen that a good link was really lost. The instruction made it possible, and that is reason enough for two lines.

To undo the change, revert it.

## Four parts that nothing starts are removed

Between March and May four helpers were written for the agent and never switched on.

One was to watch that the files for the different AI engines stay the same. One was to look at failures nobody had a recipe for and suggest one. One was to choose a leading computer for repairs when an agent runs on several. The last was to keep the Slack connection open while the server is down.

Since then no part of the program has started any of them. Other parts do some of the work. The leading computer is chosen by the ordinary rule for all work. When the server starts again, it looks in the Slack channels where a session was running and answers the newest message.

The rest is not covered. Skills are written for each engine at an update, but nobody watches whether other files drift apart later. And nobody suggests a recipe for an unknown failure. And of several Slack messages in one channel only the newest is answered. All of this was so before the change, because the helpers never ran.

The unused helpers still cost something. Every full test run compiled and tested them, and the public pages listed them. So they go, with the tests that only tested them. Test cases that also cover living parts stay. The page that shows suggestions stays as well, because the phone app reads it.

Nothing you can see changes. If the removal turns out to be wrong, undoing the change brings the files back.
