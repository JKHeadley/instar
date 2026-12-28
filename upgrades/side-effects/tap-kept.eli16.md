# A restart no longer forgets what the owner tapped while pairing

Two agents can be paired so that they may talk to each other in private. One agent makes an invitation, the other one accepts it, and then the owner of the first agent says "Finish".

If both agents belong to the same person, there is a shortcut. Under the invitation stands a button "It's one of my agents". Whoever taps it is not asked again; the pairing finishes by itself as soon as the other agent accepts.

The server kept that tap only in its memory. New versions are installed several times a day, and each one restarts the server. After a restart the tap was gone, and the owner was asked after all. It was worse for a question that was already open: its buttons no longer worked, and the question did not come back in Telegram.

Now the server writes down which owner tapped, beside the note that says in which topic the invitation was made. After a restart it repeats the tap exactly as if the button had been pressed again. It does so only if that person is still the owner and the invitation is still open and has not ended. In every other case nothing is allowed, and the ordinary question comes.

A question that still waits is asked once more, a minute after the restart, with new buttons. The old ones stay dead, so there is never more than one valid pair. If the owner has decided in the meantime, no question comes.

No secret is written down, and nobody else may tap. If the tap cannot be saved, the agent says so. The choice made on the dashboard is still forgotten at a restart. The change adds no setting. To undo it, revert it.
