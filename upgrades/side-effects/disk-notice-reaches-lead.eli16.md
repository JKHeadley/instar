# A low-disk notice from a machine with its own token reaches the lead again

An Instar agent can live on several computers at once. Each computer watches how full its own disk is. When a disk gets too full, the computer writes a notice. It does not send the notice itself. One computer, the lead, asks all the others every 15 minutes whether they have a notice, sends it to the owner, and then tells that computer: "done, I sent it".

To ask, the lead showed its own access token, a kind of password. Each computer has its own token now, so the others said "I do not know you" and gave no answer. On 23 December two of our computers did that. A notice about a full disk would have stayed there, and nobody would have read it.

There is already a better way to ask. Every computer has a secret signature that the others can check, so no password has to travel. A list says which questions may be asked that way. The question about the disk was missing from the list, and now it is on it.

That alone would have caused a new problem. The lead would see the notice and send it, but its "done, I sent it" would still be refused, because it used the token too. The other computer would keep the notice, and the owner would get the same message every 15 minutes. So the "done" now goes over the signed way as well. It says only which notice is meant and whether sending worked. It can do nothing else.

A computer that has not been updated yet refuses the new question. The lead then sends nothing for it, and nothing is sent twice. An agent on only one computer notices no change. To undo the change, revert it; nothing is stored differently.
