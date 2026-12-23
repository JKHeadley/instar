# A refused conversation list now says which step failed

**What this is about.** An agent can run on several computers and keep one list of conversation groups for all of them. Before the list accepts changes, every computer must confirm it once with its own signature.

**What went wrong.** Since 17 December four of five computers have confirmed, and the fifth refuses each time. In one morning's log it refused 1339 times. From the code, changes to conversation groups wait on every computer until it confirms. The fifth computer's log shows only a general code that means "something unexpected happened". So nobody can tell what to repair.

**What already exists.** When a computer refuses on purpose, its log already names the reason with a fixed word. Only unexpected errors lose their reason.

**What is new.** Confirming has five steps: read the token, secure the identity files, write the signature, keep the other signatures, store the token. If one fails unexpectedly, the log names that step and the kind of error, for example "graph-pin-read-token-enoent" (a file is missing).

**What keeps it private.** The text of an error can hold a file path or a value, so it is never written. Only the step and one plain word for the kind are used; anything else becomes "unknown". The computer that asked still gets the same general answer as before.

**What it does not do.** It does not repair the refusal. It shows where to look, and the repair comes after that.

**What there is to decide.** Nothing. Undoing the change brings back the general code; nothing is saved.
