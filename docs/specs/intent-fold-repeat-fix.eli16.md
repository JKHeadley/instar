# The request ledger stops repeating work


Each agent keeps a ledger of what its person asked for and whether it is really done. To answer a question about it, the server "folds" the ledger: it puts together its own records and the records copied from its other machines. That happens several times per message, on the same thread that answers every request.

Every fold re-read the agent's whole own journal, about 10 MB on the busiest machine, only to throw those records away, because the ledger already holds them. Each of its own writes also wiped the reader's cache, so nothing was ever reused. On a busy day that froze the server for up to about half a second at a time.

Now the fold reads only the other machines' journals, which are small and cached until they change. When nothing has changed, it reuses its last answer. A new write, here or on another machine, is still seen by the very next fold.
