# Backups keep known agents, settings copies stay local and Working shows what is active

**Change class:** correction — corrects: observed: a restored backup held no list of known agents, so on a new computer the history with other agents and every block was gone; on 27 December 2026 the automatic Git save of an agent took older copies of the settings file into the local history, because it knew only names that begin with config.json; on 27 December 2026 the Inbox counted a conversation under Working only by the last check of its project, so conversations with an agent at work stood under Recent — surface: backup and restore of an agent and the automatic save, the ignore files, the state copy and the file viewer and the Working section of the Inbox on the dashboard

These three small changes are tested together.

A backup now also keeps which other agents your agent knows and what you have blocked. After a restore the blocks are there again; permissions you confirm anew.

A copy of the settings file of your agent now stays on the machine, whatever you call it after the word config. Your own notes and the settings of skills are saved as before.

In the Inbox of your dashboard, "Working" now shows the project conversations in which something happened in the last five minutes, on all your machines. If a machine could not be asked, the page names it.

To undo all three, revert the change.

## A backup brings back which agents you know and what you blocked

Your agent can work with other agents. It remembers who they are, what they did together and what you have forbidden them.

If the computer was lost, a backup helped with most things, but not with this list. It was missing in the backup. The restored agent did not know anybody any more, and your blocks were gone too.

Now the list is part of every backup. After a restore the agent knows again who it worked with, and what you had blocked stays blocked.

What does not come back by itself is permission. Between the backup and the restore you may have taken a permission away from somebody, and a backup cannot know that. So everybody starts without permission, and you confirm each agent again. What was allowed before stands beside the name as a note.

If the computer already has its own list, that one counts, and the backup does not touch it. If the saved list is damaged, everything else is restored, and the message says that the blocks were left out. You should then look at the blocks yourself before the agent talks to others again.

Backups that were made before this update do not contain the list. They cannot be completed afterwards.

To undo the change, revert it.

## Copies of the settings file stay on the machine

Your agent keeps a settings file. It is a little like the note with the door code: useful at home, but it should never leave the house. So the agent has always left that one file out when it saves its work.

Before somebody changes the settings, they often make a copy first, to be safe. That is a good habit. But the copy has the same door code on it. The agent recognised such a copy only when its name began exactly like the original. A copy with a slightly different name looked to it like any other paper, and it was put into the saved work.

Now there is one simple rule. Every file of this kind in the folder of the agent whose name begins with config and a dot or a dash is treated like the original. It is not saved, not sent, and the file viewer does not show it.

The rule is the same everywhere because it is written down in one place only. Your notes about the settings and the settings of single skills are not affected. Nothing is deleted: the copies stay where you put them.

To undo the change, revert it.

## Working in the Inbox shows the conversations that are really active

Think of a workshop with many rooms. At the entrance hangs a board that says in how many rooms somebody is working.

Until now the board was filled in by a person who walked round now and then and asked each room how its big plan was going. If a room was busy but its plan had not moved a step, the board did not count it. So the board could say “one” while there was hammering in many rooms.

Now the board looks at the lamps. A lamp stays on for five minutes after somebody did something in the room. The board counts the rooms with the lamp on, each room once.

If the corridor to another building is closed, the board does not pretend that nobody works there. It says “not checked” and names the building. And if it can see no lamp at all, it shows no number instead of a zero.

One thing stays as it was: if somebody in a room is waiting for your answer, that room is not hidden among the busy ones. It stays where you see it.

To undo the change, revert it.
