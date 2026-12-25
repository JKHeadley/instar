# Two pages are open about their long lists

**Change class:** correction — corrects: observed: on 25 December 2026 the sheet of a machine listed five sessions while that machine had more, and nothing on the page said so; on 25 December 2026 the server stood still twice, for 2.9 and 2.4 seconds, while it answered the list of idle conversations; the Costs page asks for that list each time it is drawn, every 30 seconds, although the list is folded; that a page caused those two is not proven — surface: the detail sheet of a machine on the Machines page and the section "Your conversations" on the Costs page

These two small changes share no file and are tested together.

On the Machines page, the sheet of a machine lists its busiest sessions, at most five. It did not say when there were more, so a machine with many sessions looked like one with five. A last line now names both numbers. If the list is complete, nothing changes.

The Costs page asked for the long list of idle conversations every 30 seconds, although the list is folded and nobody saw it. Writing that answer can hold up the server for a moment. The page now reads the list when you open it and says when that was. The folded list therefore shows no number before you open it. To read it again, close and open it.

To undo both, revert the change.

## A shortened list of sessions says how many there are

The dashboard has a page for your machines. Tap one, and a sheet shows what is using it: the agent server first, then the sessions that need the most.

The server sends only the five busiest sessions, so that the sheet stays short. It also sends the total. The page left that total out. A machine with many sessions looked like a machine with five. It is like a restaurant bill that lists five dishes and leaves out the line "and more on the next page": the list is not wrong, but you draw the wrong conclusion.

Now a last line says "Showing 5 of 12 sessions" whenever the list is shorter than the total. The agent server is not a session, so it is in neither number. If the list is complete, nothing is added. If the server names no total, nothing is added either, because the page would have to guess.

Some older servers send all their sessions, and the page itself cuts the list after five. The same line appears there too.

The figures for processor and memory do not change, and the list does not get longer.

To undo the change, revert it.

## The Costs page reads its idle list only when it is opened

The Costs page has a section about your conversations. At its end is a folded list called "Idle for 30 min or more": conversations in which nothing has happened for a while.

The page asked the server for this whole list every time it drew itself, and it draws itself every 30 seconds. The list was folded, so nobody saw it. It is like having the full archive brought up from the cellar twice a minute and leaving the boxes at the door. The answer is long, and while the server writes it, it can do nothing else. On 25 December 2026 it stood still twice while answering this list, for 2.9 and 2.4 seconds. Whether a dashboard page had asked for it those two times is not known.

Now the page asks when you open the list, once. A line says when it was read. The page still refreshes every 30 seconds, but the open list keeps what it has. If you want it anew, close it and open it again. If the reading fails, the page says so and offers a Retry button.

One thing looks different: the folded list no longer shows a number, because the page does not know it before you open the list.

To undo the change, revert it.
