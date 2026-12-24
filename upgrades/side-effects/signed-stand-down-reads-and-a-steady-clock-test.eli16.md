# Computers of one agent can ask each other again, and one steadier test

**Change class:** correction — corrects: observed: on 2026-12-24 at 07:37 two machines answered HTTP 403 when another machine of the same agent asked for their stand-down view — surface: the pool views of stand-downs and of the completion-claim audit show the other machines, and the check against two silent copies of one conversation gets an answer

These two changes share no file and are tested together. The first lets the computers of one agent ask each other which copies of a conversation are quiet. The second makes one test independent of how fast the computer is; it changes no program.

## Machines of one agent can read each other's stand-downs and claim audit again

An Instar agent can live on several computers at once. Sometimes two of them hold a copy of the same conversation. Then one copy steps back and stays quiet, so that you do not get two answers. That is called a stand-down.

But both copies must not go quiet at the same time, or nobody answers you. So each computer asks the others: "Are you quiet in this conversation too?" It showed its own access token to ask, a kind of password. Each computer has its own token now, so the others said "I do not know you". On 24 December two of our computers refused this question.

There is already a safer way for the computers to talk. Each has a secret signature that the others can check, so no password has to travel. The question now goes that way. The same is true for a second list, which counts how often the agent said "done" and whether that could be checked.

That second list had another small fault: it waited only a quarter of a second for an answer. A signed answer takes longer, so it now waits up to four seconds.

Nothing can be changed on another computer this way; these are only questions. Ending a stand-down by hand still works only on the computer itself and still needs the owner's PIN.

A computer that has not been updated yet refuses the new way of asking and is shown as "not read", as before. To undo the change, revert it; nothing is stored differently.

## A test lets the clock move on before it replaces a folder

One of our programs clears away old work folders. Before it deletes one, it checks that the folder is still the same one it looked at earlier. If somebody has put a new folder in its place, the new one must stay.

A test checks this. It makes an old folder, deletes it, makes a new one with the same name at once, and expects that the new one is kept. On our Macs this always worked. On a rented Linux server it failed this morning: the new folder was deleted.

The reason is most likely how Linux keeps its books. Every folder has a number and a few times written next to it. When a folder is deleted, Linux gives its number straight to the next one. And the times there can stand still for a few thousandths of a second. The whole test took less than five. So the new folder could look exactly like the old one.

In real work this does not happen, because every work folder has a name of its own that is never used again. So the program stays as it is, and the test is repaired: after it has made the old folder, it waits for a fiftieth of a second. Then the clock has moved on, and the new folder carries other times.

What the test asks for stays the same: a folder that was put there by somebody else is never deleted.
