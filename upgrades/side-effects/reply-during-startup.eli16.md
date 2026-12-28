# A reply can wait for the server to finish starting

If you are waiting for an answer while your agent restarts, it matters that the answer arrives once. A message may have reached its destination even when the sender has no confirmation. Sending the same text again could leave you with two copies.

The agent can now use evidence from its own server to decide whether a reply belongs on its existing waiting list. When it can establish that the reply did not leave, it keeps the same delivery number. That lets the ordinary recovery process finish the job. When there is any doubt, the agent still treats the result as unknown.

There is nothing to switch on. An update replaces the standard reply helper and leaves a locally edited copy alone. The checks use invented messages and a temporary server. They cover both recovery and uncertainty. A real restart is a separate check after installation.

To undo the change, revert it.
