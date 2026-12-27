# Screen words end no session, and working projects fold in the inbox

**Change class:** correction — corrects: observed: the code was read on 26 December 2026, and every agent is set up with three standard phrases that end a session when one of them stands on its last thirty lines; on 27 December 2026 the two folded groups of the inbox were empty, although projects were working — surface: the list `completionPatterns` in the settings of an agent and the view Inbox on the page Conversations

These two small changes share no file and are tested together.

An agent ended a session when one of three ordinary phrases stood on its screen, even when the session had only read it in a file. Now that list is empty for new agents, and the update empties it for agents that still have exactly the old one.

The inbox has two folded groups for projects that run without you. They were empty, because one finished card or a last look at the end counted as if you were needed now. Now a project is folded while others still work on it, and it comes back into the list when only your look is left.

To undo both, revert the change.

## Words on the screen no longer end a session

Instar watches the sessions of an agent and tidies up those that are finished. The first version could only see whether the window of a session was still there. A program that had ended inside a window that stayed open was not noticed. So three phrases were added: when one of them stood on the screen, the session counted as finished.

Five days later a better check came: Instar looks whether the program itself still runs. That check sees every real end. The three phrases stayed all the same, in the settings of every agent.

They are ordinary words. A session that opens a file in which one of them stands, or writes one of them itself, has it on its last thirty lines. The next look a few seconds later then ended the session in the middle of its work, as if it had finished.

Now a new agent starts without these phrases, whichever way it is set up. An agent that still has exactly the old three loses them with the next update. A list that somebody has changed stays as it is and works as before, because somebody wanted it.

What really ended is still noticed. This was tried on a real terminal with a stand-in for each of three programs: it ends with an error, its window stays open, the list is empty, and the session is closed all the same.

One thing changes with it: a program that shows such a phrase, stays open and does nothing any more is not closed at once. It is closed by the rule for idle sessions or by the age limit.

To undo the change, revert it.

## Working projects fold in the inbox

A family has a big fridge door full of notes. Some notes say that somebody is already busy: "I am building the bird house." To keep the door tidy there are two boxes. Notes about work that runs by itself go into the boxes, and only the questions stay on the door.

But the boxes stayed empty. Whoever sorted the notes was too careful. If a note had one old line that was already ticked off, it stayed on the door. If a note said at the very end "and then please look whether you like it", it stayed on the door too, although nobody had even started to paint.

Now the sorting looks more closely. A ticked line is finished and asks nothing. "Please look at the end" asks nothing either, as long as other work on the same note is still open. So the note goes into the box.

When everything else is done and only the look is left, the note goes back on the door, because now it really is your turn. A note with a real question never goes into a box at all. And there is only one list of sorting rules now. Before, there were two copies, and both had the same mistake.

To undo the change, revert it.
