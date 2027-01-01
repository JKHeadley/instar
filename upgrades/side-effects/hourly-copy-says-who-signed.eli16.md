# The hourly copy of an agent's files says honestly which changes were signed and checked

An agent that lives on several computers keeps its files equal between them, about once an hour. Each computer can put a signature under the changes it sends, like a name under a letter. The others can then see that the change came from one of the agent's own computers.

Two things were wrong with that. First, on some computers the program that signs did not accept the form in which the key is stored. The changes then went out without a signature. Second, nobody looked at the signatures that arrived. The code had a place for it, but the place was empty, and an empty answer looks like a good one.

Now a small program of our own signs with the same key where the usual one refuses it. Each computer keeps using its own key, and no second copy of it is made. If neither program can sign, copying continues unsigned and the agent reports it.

And every change that arrives gets one of four answers. Verified: a known computer signed it. Unsigned: there is no signature. Failed: there is a signature, but it is not from a known computer, or the text was altered afterwards. Unchecked: we could not tell, for example because a key was missing. Unchecked never reads as good and never as bad. If Git cannot list the incoming changes, the whole check is recorded as unchecked.

These answers are written into the record. They stop nothing: a change without a signature is still taken, as before. That is on purpose. First we want to see honest answers for a while.

To undo the change, revert it.
