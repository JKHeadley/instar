# An agent key that cannot be read is refused clearly

Your agent has a key. Its own helpers show that key at the door of the server, and the server compares it with the one in its settings.

Sometimes the settings hold only a note that says "the key is in the safe", and the safe did not open. Then the server had nothing to compare with. It tried anyway, stumbled, and answered with an internal error. Nothing told anybody what was wrong, neither at the start nor later.

Lately it became worse. With a PIN set, the server used the key already while starting, stumbled there, and did not start at all.

Now the server looks first whether it has a real key. If there is something in the settings that is no key, it says so in one sentence when it starts. And at the door it answers: the key of the agent is not available. That is a clear answer, and it also says that it is for now and not for ever.

An agent that never had a key works as before. Phones and dashboard sessions have their own proof and are not touched. The server does not try to find the key by itself; somebody has to restore it and start the server again.

To undo the change, revert it.
