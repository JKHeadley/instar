# Two answers that are checked first

**Change class:** correction — corrects: observed: a review on 24 December 2026 ran the released version and saw a machine take over a list of machines from a sender that was not the machine in charge; and two agents reported, and a test on the same day showed again, that four requests about a memory answer as if they were done although the memory does not exist — surface: the lease message between an agent's own machines, and DELETE /semantic/forget/:id, POST /semantic/verify/:id, POST /semantic/supersede, POST /semantic/connect

These two changes share no file and are tested together. In both the server believed what a message said and did not look at what it knows itself.

One agent can run on several computers. The computer in charge passes the name of a new one on to the others, together with the message "I am in charge" that it sends anyway. Every computer already works out from signed messages who is really in charge, but for the list of names it did not ask for that result. Now it does. A real computer in charge notices nothing.

When an agent asked its server to delete a memory and the entry number had a slip, the server answered "deleted" although nothing was deleted. The person heard "done" and the memory stayed. Now the server looks first and says "Entity not found". The same holds for confirming, replacing and linking memories.

There is nothing to set.

## The machine list is taken only from the machine in charge

One agent can run on several computers. When a new computer is added, it is introduced to one of them. The computer in charge then passes the new name on to the others, together with the message "I am in charge" that it sends anyway.

That message is signed, and every computer already works out from the signed messages who is really in charge. But for the list of names the receiver did not ask for that result. It was enough that a computer it already knew said "I am in charge" and that the number in the message fitted.

Now the receiver asks its own result first. Only if the sender is the computer it recognizes as being in charge does it take over new names. All other parts of the message are handled as before.

A real computer in charge notices nothing: its list is taken over as before, also after another computer has taken charge.

## A memory that does not exist is not reported as deleted

An Instar agent keeps a store of things it has learned. Every entry has a long number that no person would remember, something like 3f9a and thirty more characters. When the agent wants to delete an entry, it tells its server: please delete the entry with this number.

If the number had a slip, nothing was deleted, because no such entry exists. But the server answered "deleted" all the same. So you ask your agent to forget your old address, it says "done", and next month it uses the old address again. Nobody had noticed anything.

Three other requests had the same fault: saying that an entry is still true, replacing an old entry by a new one, and linking two entries. With replacing it was worse. If the number of the new entry was wrong, the good old entry was marked as doubtful in favour of one that does not exist.

Now the server looks first. If there is no such entry, it says "Entity not found" and changes nothing. It is like a librarian who says "we have no such book" instead of "I have thrown it away".

If you delete the same entry twice, the second time is now answered with "not found". That is true: it is already gone.

Nothing is stored differently. To undo the change, revert it.
