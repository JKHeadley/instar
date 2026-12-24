# Every computer of an agent knows the others, and real promises are read first

**Change class:** correction — corrects: observed: on 23 and 24 December 2026 three of one agent's five machines had an incomplete machine list, and one of them refused about 3,700 requests a day; on 24 December 1,253 of the 1,440 open entries before the promise review were messages between two of the agent's own sessions that nobody had confirmed — surface: machine list and lease message between an agent's own machines; the promise review job

These two changes share no file and are tested together. The first lets the computer in charge pass on the computers it knows. The second lets the agent read the promises it really made before the notes between its own sessions.

## The machine in charge passes on the machines it knows

One agent can live on several computers. To add a computer, the owner pairs it with one of the others. From then on these two know each other: each has the other's public keys and address.

The remaining computers were not told. They only heard of it if their files were shared by git, and on many agents they are not. So a computer refused requests that concerned the new one, and nobody saw why. On one agent three of five computers had an incomplete list. One of them refused about 3,700 requests a day and had waited a week for three confirmations. When the two missing entries were added by hand, the confirmations came in by themselves within seconds.

The computer in charge already sends every other computer a short signed message again and again, to say that it is still in charge. Now that message also holds the public entries of the computers it knows. A receiver adds those that it does not have. It never changes an entry it already has, it never brings back a computer that was removed, and it takes the list only from the computer that is in charge now. The list holds public keys and addresses, never a secret one.

## The promise review reads real promises first

An Instar agent keeps a list of what it promised. A few times a day it goes through the list and asks: Is this done? Is it still needed? How important is it? It looks at no more than 30 entries at a time.

The agent also works in several sessions that write to each other, a bit like colleagues in an office. If one of these messages names a time, an entry goes onto the same list by itself, so that nothing gets lost. That is useful, but there are very many of them. On 24 December they were 1,253 of 1,440 open entries. So the agent spent most of its review on its own office mail, and the promises to people had to wait.

The review now skips these entries. It does not guess from the words. Each entry stores where it came from, and only one that came from such a message, and that nobody has confirmed as a real task, is skipped. It ends by itself after seven days, as before.

Three kinds are never skipped: a task that was given on purpose, one that somebody has confirmed, and anything a person is waiting for or was waiting for.

One sentence was added to the instructions as well. If you asked for two things and only one is proven, the promise stays open. Before, a summary that had been sent could be taken for the result.

To undo the change, revert it. No entry is changed or deleted by it.
