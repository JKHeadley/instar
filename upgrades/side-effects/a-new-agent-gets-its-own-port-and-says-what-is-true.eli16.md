# A new agent gets its own port, owners hear that reports ended, and checks find every project

**Change class:** correction — corrects: observed: during setup on a computer with a second user account a new agent was given a port on which an agent of the other account was already answering, and setup said it had started; on 26 December 2026, read in the source, an agent stopped sending fault reports without a recorded yes, and nothing tells an owner that they were sent before; Codex reads only the first 32,768 bytes of AGENTS.md, and in real files the five rules every turn needs stood far behind it, so Codex sessions never saw them; a file made fresh at the first conversation held none of them; on 27 December 2026 every progress check of a project confirmed on another machine recorded that it could not check, and the project stood still for two and a half hours — surface: creating an agent with the installer or the Mac app and one message in the conversation of the owner and the instruction file of Codex sessions and the progress check, the wake-up of a project that stands still, and the pause between two restarts

These four small changes are tested together.

A new agent always gets its own free port, and setup says that it has started only when this agent itself answers.

If your agent sent reports about faults in Instar without asking you, it now tells you so once, and that this has stopped.

An agent on Codex now reads the rules it needs in every turn; before, they stood too far back in its file.

If your agent runs on several machines, it now also looks after projects you confirmed on another one; before, each check ended with "could not check".

To undo all four, revert the change.

## A new agent gets a port that is really free, and setup checks that the right agent answers

Every agent on a computer answers on its own number, called a port. When you create an agent, setup looks for a number that nobody uses.

Until now setup looked at the list of running programs for that. On a computer with several user accounts this list has a gap: it does not show what runs in the other accounts. So a new agent could get a number that was already in use there.

What followed was hard to see through. The new agent could not start. Then setup asked at that number whether the agent was running, and somebody answered: the agent of the other account. Setup took that for a yes and said that everything was ready.

Now setup really tries the number. Only if nobody answers there and it can be opened for a moment does the new agent get it. The number is held for five minutes, so that two setups at the same time do not get the same one.

And setup no longer accepts just any answer. The new agent writes down when it started and how long that took. The answer must fit this note exactly. If it does not fit, setup goes on waiting, and in the end it says honestly that the agent did not start.

One limit stays. The five-minute hold stands in the list of one account. An older version of Instar in the same account does not know the hold and can lose it, and another account has its own list. There the real try decides: it sees an agent that is already running, but not one that starts in the same second.

To undo the change, revert it.

## The owner is told once that fault reports are no longer sent

Your agent can write down problems it finds in Instar, the program it runs on. In the past it also sent these notes to the people who maintain Instar, and it did not ask you first.

That has stopped. Nothing is sent any more unless you have said yes. But nobody told you about it, and you should know.

So your agent now tells you, once, in your own conversation with it: "Until now I sent fault reports without asking you. That has stopped."

It says this after one of its ordinary answers. It is not a question, and you do not need to do anything. If your agent never sent such a report, or if you were asked about it before, it says nothing.

If the message cannot be delivered, your agent tries again later. If it is unsure whether you got it, it does not say it a second time.

To undo the change, revert it.

## Codex reads the needed rules first

An agent reads a file with its rules before it starts. Codex, one of the programs an agent can run on, reads only the first part of that file and stops, without saying so.

Instar kept adding new sections at the end. After a while the most important rules stood far behind the place where Codex stops. It is like a letter whose first page has the weather and whose tenth page says "please lock the door", for a reader who only ever reads page one.

Now the rules needed in every turn come first. Instar looks after each update whether they still stand before the stopping place, and moves them there if not. A new file gets them at once. No sentence is changed or removed, only the order. If these rules together ever became longer than the part Codex reads, the last of them would be cut off again; today they fill less than half of it.

To undo the change, revert it.

## The progress check finds a project confirmed on another machine

Your agent can work on more than one computer. Think of two offices. In the first office you say: this is a project, please look after it. The note about it goes into the folder of the first office. The work itself is done in the second.

Every day someone in the second office checks whether the project moves. They opened only their own folder. Your note was not in it, so they wrote down "could not check" and went on. That happened at every check. When the project stood still, nobody noticed and nobody started it again. Once it stood still for two and a half hours that way.

The page that shows you your projects did it right all along: it looks into the folders of all offices. Now the daily check does the same, with the very same reading.

What was done, and when, still comes only from the office that does the work, so nobody counts something twice. And if one folder cannot be opened, the check says so and does not guess.

You need to do nothing. Projects you confirmed on any of your machines are looked after from now on.

To undo the change, revert it.
