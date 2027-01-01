# A running Codex session at its usage limit moves to an account with room

An agent can have several accounts for the same program. Each account has a usage limit. When one is used up, the program refuses to go on until the limit is over.

For Claude the agent already had a way out. Its server sees the line about the limit on the screen, looks for another account with room, and moves the running session there. The conversation goes along.

For Codex the same way was built too, but it never began. The server did not recognise the line that Codex writes. So a session stood there and refused every message, although another account of the same agent had plenty of room. We saw three conversations like that on one day, each for more than twenty minutes.

Now the server knows the line of Codex as well. It takes about ten minutes, because the server first asks for a fresh reading of the account and moves the session only when that reading confirms the limit. Then the session starts again under the other account, with its conversation and with the message that was refused.

The server must not be fooled by the same words in a letter or in a test. Codex writes its own line at the very left edge of the screen. Everything it only quotes is moved in a little. So only a line at the left edge counts, and only if no work follows it.

If no other account has room, the session waits, as it did before. Nobody gets a message that promises something untrue.

We tried it once with the real program, on an agent made only for the trial, with invented accounts. The session was refused, moved by itself after eleven minutes, and answered the next message. A stand-in took the place of the model, so we have not yet seen a real model finish an interrupted task this way.
