# Fewer program starts, and a record that names the rest

**Change class:** correction — corrects: observed: on 2026-12-24 one agent's server stood still 331 times between 06:08 and 13:04 PT, 630 seconds together; it had started 181 full process listings in 105 seconds for idle sessions and 72 to 144 programs every 30 seconds for the watchdog, and its record of slow calls explained only 63 of the seconds — surface: the server's background work with many sessions open, and the record of slow calls an agent reads after a freeze

These three changes share no file and are tested together. A server sometimes stands still for some seconds, and then nobody gets an answer. Part of its work was needless. Twice a minute it checked every session for stuck commands, and for each session it asked the computer for the same lists again. Every few seconds it asked, for each waiting session, for the list of all running programs, although a neighbouring check had just written it down.

Now both checks share one list for a short time. Before the server interrupts or closes anything, it looks again, as before.

The third change helps to find what is left. The server keeps a record of steps that held it up. It saw only helper programs. Now it also sees file work and program starts, and it adds up the many short ones.

We do not claim that the standstills end with this. How much it helps, the record will show.

## The watchdog reads its lists once per round

Imagine a night guard in a hotel with 24 rooms. Twice a minute he checks whether something in a room has got stuck. For each room he walks down to the reception, reads the board that lists all rooms and everybody in them, walks back up, and looks after one room. Then he walks down again for the next room. The board is the same every time. Worse, for most rooms he walks down a second time, because a second question on his list needs the same board.

That is how our watchdog worked. The board is the computer's list of running programs. Each walk is a small program that the server has to start, and starting a program is work the server must do itself, on its only main road. With 24 sessions open that was 72 to 144 walks every half minute.

Now the guard reads the board once at the start of his round, takes a copy, and uses it for all rooms. The copy is thrown away after five seconds, and at the start of the next round in any case. So he never works from an old board, and he can still see from one round to the next whether something has moved.

One thing stays exactly as it was. Before the guard interrupts anybody, he goes and looks at that one person again: is it still the same one, doing the same thing? If anything has changed, he does nothing. So a copy that is a few seconds old can never lead to the wrong program being stopped.

What we do not claim: this does not end all the moments in which the server stands still. It removes one regular cause of needless work. How much it helps we will see in the server's diary after the installation.

## The idle check shares one listing

Imagine a school office that wants to know, every five seconds, whether the pupils who sit quietly at their desks still have something running, perhaps a machine in the workshop. To find out, the office asks for the list of all machines in the building. The list is long, and somebody has to be sent to write it down.

Until now the office sent a new person for every single quiet pupil. Ten quiet pupils meant ten people walking off, one after another, and all ten came back with the same list. Five seconds later it began again.

In our server the pupils are sessions that wait at their prompt, and the person sent off is a small program that lists everything running on the computer. Sending somebody off is work for the server itself, on its only main road. We counted: in 105 seconds the server started 181 of these listings, half of everything it started at all.

The funny thing is that the office already had a shared list. A neighbouring check writes it down once and lets everybody look at it for two seconds. Only this one check did not know about it. Now it looks at the shared list too.

What stays the same: the question, the way the answer is worked out, and the careful side of it. If the list cannot be read, the server assumes that the session is still busy and leaves it alone, exactly as before. The list may be up to two seconds old. The older sister of this check has worked with the same two seconds for a while, and a session is only ever closed after a long time of quiet, not after one look.

What we do not claim: this does not end all moments in which the server stands still. It takes away the largest single group of needless program starts that we have counted.

## The record of slow calls names file calls and program starts

The server of an agent does one thing at a time. If one piece of its work takes three seconds, every message and every page waits three seconds. We call that a freeze.

To find out what held the server up, it keeps a small record: whenever it had to wait for a helper program for more than a quarter of a second, it writes down which one and who asked for it. On 24 December that record explained 63 of 630 frozen seconds. The other nine tenths stayed a riddle.

A look from outside showed why. The server was mostly waiting for the disk. It asked "is this file there, and how big is it?" and had to wait for the answer. It also waited while the system started new programs. Neither was in the record, because the record only watched three functions.

Now the same stopwatch also stands at twenty file functions and at the start of programs. It costs less than a millionth of a second each time. And because a thousand quick questions hold the server up as long as one slow one, it adds them up: every five minutes it writes one line with the ten places that used the most time. It is like a shop that wrote down only the large bills and wondered where the money went. Now it adds up the small ones too.

The record never contains the name of a file, its contents or what was given to a program. It changes no result. The existing setting switches the whole record off. This change repairs no slow place yet; it tells us which ones to repair. To undo it, revert it.
