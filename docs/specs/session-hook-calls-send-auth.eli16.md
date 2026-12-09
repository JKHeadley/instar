# Sessions start with their conversation again — in plain words

Every time the agent starts a new working session, or recovers one after its memory was compacted, a small start-up script asks the agent's own server for a few things: the last 30 messages of the conversation the session belongs to, a reset of its scope tracking, and a guide to what the agent can do. The server only answers requests that carry the agent's private key. Three of those requests were sent without the key, so the server refused them, and the script quietly carried on as if nothing had happened.

The result: sessions started without the recent conversation in front of them. They did not know what had just been said, and they did not know that they did not know. That is how an agent can answer a person as if the last few messages never happened, or redo work that was already finished.

This change makes the script send the key on those requests, exactly the way it already does on a dozen others in the same script. The key goes only into the request itself; it is never printed anywhere. And if the conversation still fails to load for some other reason, the script now says so in one plain line, so the session knows to go and read the conversation before replying, instead of carrying on blind.

Nothing changes for you. Every agent picks this up on its next update, because these start-up scripts are rewritten on every update. Undoing it is a single revert.
