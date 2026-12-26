# A machine is found again after a restart, and four small things work as they should

**Change class:** correction — corrects: observed: on 25 December 2026 a restarted machine answered nobody for eight minutes, because its server had started before its private network and announced only its home address; reported once on 27 November 2026 and repeated on 25 December 2026 with a made-up job: a note of 3,000 letters was gone from the run record; a check mistook the name of a file in a delivery receipt for an internal job name and held back the message, reported on 10 December 2026; from 23 November to 8 December 2026 the check of the capability map reported the same change in every run, although nobody had changed a file; on a page with seven tab controls of its own, the browser script for Linux refused every command, although the window had one browser tab, reported on 19 December 2026 — surface: how the computers of one agent find each other after a restart and the note a job leaves for its next run and a receipt can include the delivery filename without triggering this particular warning and what an agent answers when it is asked which of its parts were changed and the browser helper for Linux

These five small changes share no file and are tested together.

A computer tells the other computers of the agent its addresses once, when its server starts. If its private network comes up a little later, that address is missing, and the others cannot reach it until the next start. Now the server looks every 30 seconds for a missing address and announces it once it is there.

A job can leave a note for its next run. If the note was too long for the record, it was dropped and the next run was given an older one. Now it is cut to what fits, with a line that says so. If nothing fits, the next run gets no note instead of an old one.

An agent can include the full name of a delivery file in its receipt. Before, part of that name looked like an internal job name, which could stop the receipt from reaching you. The rest of the message is still checked.

An agent checks from time to time whether any of its parts were changed. If it had a hook with the same name as a built-in one, the check reported a change every time, though nothing had changed. Now the two are kept apart, and the check names the one that really changed.

An agent that drives a browser on Linux could not use a page that shows a row of tabs of its own, because it took them for several browser tabs and stopped to be safe. Now it can tell the two apart. With two real browser tabs open it still stops.

To undo all five, revert the change.

## A machine announces an address that comes after its start

Change class: correction — corrects: observed: on 2026-12-25 from 13:53 to 14:01 Pacific a restarted machine answered nobody, because its server had started before its private network and announced only its home address — surface: how the computers of one agent find each other after a restart

Imagine five friends who tell each other every morning where they can be reached. One of them calls the others before his mobile phone has signal, so he gives only the number of the phone in his kitchen. The kitchen phone cannot be called from outside. All day long the others think he is not there, although he sits at home and waits.

The computers of one agent do the same. When a computer starts, it tells the others its addresses: one in the house, one in a private network that works from everywhere, and a public one if it has one. It did this once. If the private network was a little slower than the agent, that address was missing, and nobody outside the house could reach the computer until it was started again.

This happened on 25 December 2026. A computer in another network was restarted. It was ready after 44 seconds, and still nobody heard it for 8 minutes, until somebody noticed and announced the address by hand.

Now the computer remembers that an address was missing. Every 30 seconds it looks at its own list of networks. As soon as the missing address is there, it announces all of them once more and stops looking.

It asks nobody and sends nothing while it looks. A computer that had all its addresses at the start does not look at all. A computer without a private network goes on looking, which costs almost nothing. If nothing new appears, everything stays as it was.

## A long note for the next run is cut, not dropped

Some jobs run again and again, and each run can leave a note for the next one: "I got to here, go on there." That is how a job remembers.

The record of a run has a fixed size. When everything together was too large, parts were thrown out, and the note was one of them. It was thrown out whole. The next run then looked for the last note, found one from an earlier day, and took it for the newest. It is like finding last week's shopping list on the fridge because today's was too long for the magnet. This was reported once on 27 November 2026, and repeated on 25 December 2026 with a made-up job.

Now a note that is too long is cut. The next run gets its beginning, and a line at the end says that it was cut there.

The run's own thoughts about itself, its reflection, now give way before the note does. The next run works with the note; of the reflection only a short preview is read.

If there is no room for even a little of the note, the next run gets no note at all. A gap is honest. An old note that passes for a new one is not.

One thing is new beside that: whoever leaves an EMPTY note by hand now also hides the older one. That fits what they said, which is "nothing".

The size of the record is the same as before.

To undo the change, revert it.

## A delivery file name is not a job name

A delivery receipt often gives you the name of the file to look for. One kind of receipt includes a long string of letters and numbers in that name. The string helps distinguish one delivery from another. On 10 December the check that keeps internal job names out of replies mistook part of that filename for a job name and held the receipt back.

The check had stopped reading at the dot before the file extension. That left a sequence of words and numbers joined by dashes, just like the labels used to track work inside the system. The rest of the filename supplied the missing clue.

The job name check now sets aside only a complete delivery name made of two lowercase words around a string of 64 hexadecimal characters, with a dash on either side of that string and the usual zip ending. It keeps the surrounding text in place so that a tracking number written next to the filename is still visible to the check. A shorter name, an added extension or a missing ending gets the usual review. The other checks still read the whole message.

To undo the change, revert it.

## Two hooks of one name are kept apart

An agent keeps a list of everything it can do, and from time to time it compares this list with what is really there. If a part has been changed, the comparison says so. That is useful, because nobody should change the parts of an agent without anybody noticing.

Some of these parts are hooks: small programs that run at fixed moments. Some come with the agent, others are made by its owner. They lie in two different folders. Now and then the owner gives a hook the same name as a built-in one.

The list had one line for each name, not for each hook. So one of the two overwrote the other. At the next comparison the agent looked at the first hook, found the line of the second one and said: this has been changed. It said so every time, for weeks, and nothing had been changed.

It is like two people called Anna in one address book with room for one Anna only. Now the second one is written down as "Anna, own", and each has her own line. If one of them really changes, the list names the right one.

To undo the change, revert it.

## Tab controls of a page are not browser tabs

An agent can use a browser on a Linux computer, much like a person: it looks at the page, clicks and types. To be safe it works only when the browser window has exactly one tab. With two tabs open it could type into the wrong one, and nobody would notice.

Many web pages draw tabs of their own. A settings page may have seven little tabs in a row: account, security, notices and so on. These belong to the page, like the dividers in a folder. The browser still has one tab only.

The agent could not tell the two apart. It counted the dividers too, came to eight, said "more than one tab" and refused everything. On such a page it could do nothing at all.

Now it asks of every tab: does it lie inside the page? If so, it is a divider and does not count. If the agent can not find out where a tab belongs, it counts it and stops, as before. A wrong stop costs one more try. Typing into the wrong tab could do real harm.

To undo the change, revert it.
