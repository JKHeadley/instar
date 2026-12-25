# An honest question and fewer writes

**Change class:** correction — corrects: observed: on 24 December 2026 five cards in the list of an owner said "looks done and needs your OK" while an item was still open for the owner to judge; and in the outage of 21 November 2026 the new lead froze while it wrote the file of waiting document rows once per row at every sync (20 waiting rows cost 41 writes on the code before this change) — surface: the project cards of the Chief of Staff on the work board and in Needs you, its daily note, and the synchronisation of documents between machines

These two changes share no file and are tested together.

The Chief of Staff keeps a short list for every project of what must be true before it counts as done. A machine can check some points; others only the owner can judge. When the machine-checked points were true, the owner got a card saying that the project "looks done and needs your OK", although a point was still open. On 24 December five such cards stood in one list. Now the card says that the project needs a decision and asks the open point in its own words. The cards still appear, because some of them are real questions.

An agent can run on several machines, which send each other the changes to its documents. A change whose signer is not known yet is put aside in a waiting file. Every later look wrote the whole file once for each waiting change. On 21 November this kept a machine so busy that it stood still just when it had to take over. Now the file is written only when something in it is different. What counts as genuine is checked exactly as before.

There is nothing to set.

## Project cards ask the open point

The Chief of Staff keeps a short list for every project: what must be true before the project counts as done. Some points can be checked by a machine, for example whether a certain change has landed. Others only the owner can judge, for example whether an app feels finished.

When all the machine-checked points were true, the owner got a card saying that the project "looks done and needs your OK". That was too much. The machine had checked one or two landed changes from weeks ago. It had not looked at the point that was still open. On 24 December five such cards stood in the list, and the owner had already said about one of them that the project was far from done.

With this change the card no longer claims anything. It says that the project needs a decision and asks the open point in its own words: "Decide: the app and dashboard feel finished for now". The daily note does the same. The card also no longer sends the owner to a button that is not there.

The cards still appear. Some of them are real questions, and hiding them would be worse than a wrong title. When nothing is left for the owner to judge, the old words stay, because then they are true.

## Waiting document rows are written once

Your agent can run on several machines, and they send each other the changes to your documents. Each change is signed by the machine that made it. When a machine receives a change and does not know the signer yet, it cannot tell whether the change is genuine. It puts the change aside in a waiting file and looks again later.

The looking again was done in a wasteful way. For each waiting change the machine took it out, saw that it still had to wait, put it back, and wrote the whole file to disk. With twenty waiting changes that was twenty writes for one look. With thousands it was so much work that the machine did nothing else. That is what happened on 21 November 2026, when one machine failed and another one took over: the new one stood still at the moment it was needed most.

Now a change that goes on waiting simply stays where it is. The file is written only when something in it is really different: a new change arrives, or a waiting one can finally be applied. A look at waiting changes that finds nothing new writes nothing.

What counts as genuine does not change. Every change is checked exactly as before. If the machine stops in the middle, the file still holds everything that was waiting.
