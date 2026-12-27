# An agent asks its key store and a finished message index less often, and tests keep out of the real agent list

**Change class:** correction — corrects: observed: on 27 December 2026 the server of an agent on Linux stood still for about half a second twice a minute while it asked the key store of the system for a key that is not there; on 25 and 27 December 2026 a server answered nobody for seconds at a time while it read a search index again that was already complete; on 27 December 2026 a test machine listed an agent as running that only a test had made, and therefore said of itself that it could not come back alone after a restart — surface: reading the agent's own stored secrets on Linux and the background work that prepares conversations for search by meaning and the agent list of a machine on which the test suite runs

These three small changes share no file and are tested together.

On Linux the agent asked the key store of the system every minute for a key, and on a busy computer each question stopped its server for about half a second. Now it remembers the answer for ten minutes. Before anything is saved the store is always asked afresh.

An agent keeps an index of its messages so that it can search by meaning. When the index was complete, the agent still looked up every message again on every round, and its server answered nobody for seconds. Now a complete index rests for an hour.

A test that plays "a new agent moves in" wrote its play agent into the real list of the machine, which then believed for ten minutes that another agent runs there. Now every test has a temporary list of its own.

To undo all three, revert the change.

## On Linux the agent asks the key store less often

Change class: correction — corrects: observed: on 2026-12-27 the server of an agent on Linux stood still for about half a second twice a minute while it asked the key store of the system for a key that is not there — surface: reading the agent's own stored secrets on Linux

Imagine a porter who has to know whether a spare key hangs in the cabinet at the end of a long corridor. The porter walks there every minute, looks, finds no key, and walks back. While the porter is away, nobody at the door gets an answer.

The agent did that on Linux. It keeps its key somewhere else, in a file, but it went on looking into the cabinet of the system every minute. On a busy computer each walk took about half a second, and there are two hooks to look at.

Now the porter remembers the answer for ten minutes.

Two rules stay as they were. If the cabinet was stuck and could not be opened, the porter does not note "no key"; that would be a guess. And before the porter hangs up a new key, there is always a fresh look, so that no key that is already there is replaced.

One rule is new. Before something is locked away, the porter always looks which key hangs there now, even if one is remembered. Otherwise it could be locked with a key that has been exchanged.

There is a small price. If somebody else hangs a different key there, the porter may notice it up to ten minutes later instead of one.

To undo the change, revert it. Nothing is stored differently.

## A finished message index no longer holds up the server

Change class: correction — corrects: observed: on 2026-12-25 and 2026-12-27 a server answered nobody for seconds at a time while it read a search index again that was already complete — surface: the background work that prepares conversations for search by meaning

Imagine a librarian who keeps a card for every book. All cards are written. And still the librarian walks along every shelf all day long, book by book, to see whether a card is missing. While walking, nobody at the desk gets an answer.

That is what the agent did. It keeps cards for old messages, so that it can find them by their meaning. When all cards were written, it began again at once, over and over.

Now the librarian takes a break of one hour after each complete round. The newest books are still looked at every time, so a new one gets its card quickly. And during a round the librarian looks up after every 25 books, in case somebody is waiting at the desk.

There is a price. If somebody changes an old book, or an old book arrives late from another library, its card can be wrong or missing for a good hour. If you search for a word, you still find the book at once, because that kind of search looks into the books and not at the cards.

To undo the change, revert it. Nothing is stored differently.

## Every test worker has its own list of agents

Change class: correction — corrects: observed: on 2026-12-27 a test machine listed an agent as running that only a test had made, and therefore said of itself that it could not come back alone after a restart — surface: the agent list of a machine on which the test suite runs

Every computer has a guest book. Each agent that lives there writes its name in it, and others look into the book to see who is home.

The tests of our program also play "a new agent moves in". They did it so faithfully that they wrote the name of their play agent into the real guest book. Ten minutes long the book said that somebody lives there who does not exist.

That sounds harmless. But before the computer restarts, it looks into the book and asks whether everybody can come back by themselves. The play agent could not, of course. So the computer said: better not.

Now every test gets a small guest book of its own, which is thrown away afterwards. The real one stays clean. In normal life nothing changes, because nobody hands out the small book there.
