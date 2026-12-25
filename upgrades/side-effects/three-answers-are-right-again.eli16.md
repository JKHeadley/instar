# Three answers your agent gives are right again

**Change class:** correction — corrects: observed: on 25 December 2026 the guard that helps a session after its memory was shortened found no transcript in 255 of 255 cases of one log; a report (fb-e96fd5e4-a) of 25 December 2026 of one warning that hid the names of all three refused job files; a report (fb-71769bec-a) of 25 December 2026 of a browser reported as ready on Windows with Linux inside, although PowerShell could not be reached — surface: the guard for sessions whose memory was shortened and the warning that the list of scheduled jobs is incomplete and the answer whether the browser of the agent works

These three small changes share no file and are tested together.

When a long conversation is shortened, your agent has to get its notes back before it can go on. A guard makes up for it if that is missed. It often could not find the transcript of the conversation and waited three minutes. Now it finds it and helps after about thirty seconds.

When some of the files that describe the scheduled jobs of your agent are faulty, you get a warning. It only said that the list is incomplete. Now it also names up to three of the files and says how many more there are, so the search is short.

If your agent runs in the Linux part of a Windows computer, it needs two Windows tools to use the browser. It said that the browser was ready without looking for them. Now it looks first, and if one is missing it names the tool instead of failing at the first web page.

To undo all three, revert the change.

## The compaction guard finds the transcript

A long conversation has to be shortened from time to time so that your agent can go on. Afterwards a small guard looks after it: did the agent get its notes back, and is it going on?

To know that, the guard looks into the diary of the conversation. In the diary there is a line that says: the shortening is finished. After that line the guard waits half a minute. If the notes have not come by then, it brings them itself.

But the guard was looking in the wrong drawer. The name of the drawer is made from the address of the project, and every dot in the address becomes a dash. The guard left the dot as it was. It also did not know that there is a drawer for each login.

So it never found the diary, and to be safe it waited three whole minutes. And when it had helped, it could not see that the help had arrived.

Now it uses the same drawer names as the program that writes the diary, and it looks for the diary of exactly this conversation, never for that of a neighbour.

To undo the change, revert it.

## The warning about faulty job files names them

Your agent has a list of jobs it does by itself, and each job is a small card. If something important is missing on a card, the card is put aside.

Then a warning comes: the list of jobs is not complete. That is right, but it is not much help. Which card? You would have to take every card in your hand and look.

The helper who puts the cards aside knows their names. He just did not pass them on.

Now the warning says: look at the card for the night job. If there are more than three, it names three and says how many others there are, so that the message stays short.

Nothing else changes. The cards are checked as before, and the warning comes just as often as before. You only no longer have to guess which card it means.

To undo the change, revert it.

## On Windows, ready means the browser can start

Some people run a small Linux computer inside their Windows computer. If your agent lives there and wants to use the web browser, it has to ask Windows for help, through a special door.

Until now, when asked whether the browser was ready, the agent just said: yes. It had only looked whether it lived inside Windows, not whether the door was there.

On one computer the door was missing. The agent said ready, and the first time it tried, it stood in front of a wall.

Now it looks first. Is the door where it usually is, or where the owner said it would be, or anywhere on the usual paths? And is the second little tool there that translates addresses?

If something is missing it says so, and it says what. It only looks. It does not open the door for the test.

To undo the change, revert it.
