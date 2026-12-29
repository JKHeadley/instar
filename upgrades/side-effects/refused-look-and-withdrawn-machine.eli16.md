# A refused look no longer ends the server, and withdrawn machines leave the promises

**Change class:** correction — corrects: observed: on 28 December 2026 the server ended itself when the system did not permit the start of ps, and on 28 December 2026 the list of promises over all machines still held open promises of a machine that had been withdrawn, and no machine could close them — surface: the regular look at running sessions, and the list of promises over all machines

These two small changes share no file and are tested together.

Your agent regularly looks at the list of running programs to see whether its sessions are still at work. On some computers the system may refuse that look. Until now this could end the whole server for a moment. Now a refused look is one line in the log, the next look comes as usual, and no session is ended or reported because of it. A list that could not be read says nothing about a session, so the session is kept until a later look succeeds. There is nothing you have to do.

An agent can live on several computers, and each keeps a copy of the promises of the others. When a computer was taken out for good, its promises stayed on the page as open and late, and nobody could finish them. Now they no longer appear there, and the answer says how many computers were left out. The copy stays on the disk. A computer that is only switched off stays on the page. If the list of computers cannot be read, everything is shown as before.

To undo both, revert the change.

## A refused look at the running programs no longer ends the server

Imagine a caretaker who walks through a house every two minutes and looks which rooms have a light on.

One day the door to the stairs is locked. Until now the caretaker was so startled that they dropped everything and went home. The whole house stood without a caretaker, only because of one locked door.

Now the caretaker writes one line into the notebook: “Door was locked.” Two minutes later they simply try again.

There was a second mistake. When the caretaker could not see a room, they wrote “no light on”. After two such notes it looked as if nobody lived there any more. But nobody had looked!

Now the notebook says “not seen”. And “not seen” is never a reason to think that a room is empty. The caretaker waits until the door is open again, and only then starts to count.

So a locked door is just a locked door. The house keeps its caretaker, and nobody is taken for gone because somebody could not look.

To undo the change, revert it.

## A withdrawn machine leaves the list of promises

An agent can live on several computers. Each computer writes down its own promises and keeps a copy of the promises of the others. That way one page can show them all.

Sometimes a computer is taken out for good. Its promises stayed in the copies. The page then showed them as open and late, day after day. Nobody could finish them, because a promise can only be closed on the computer that made it.

Now the page asks whether a computer has been withdrawn. If so, its promises no longer appear there, and the answer says how many computers were left out. The copy itself stays on the disk, so nothing is lost and somebody can still read what was owed.

A computer that is only switched off stays on the page. If the list of computers cannot be read, everything is shown as before.

To undo the change, revert it.
