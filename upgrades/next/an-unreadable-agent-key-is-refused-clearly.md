# An agent key that cannot be read is refused clearly

## What Changed

If the key of the agent stands in the settings but cannot be read, the server says so when it starts. Requests with the ordinary agent key are then answered with "agent-key-unavailable" and not with an internal error.

## What to Tell Your User

If the server says at its start that the agent key is unavailable, the key must be restored and the server started again. Until then replies can be delayed.

## Summary of New Capabilities

None. This corrects how an unreadable key is reported.

## Evidence

The cases use invented keys only. A running server with an unreadable key answers a request with a key with 503, one without a key with 401 as before, and works again as soon as the key is back. Dashboard sessions keep their own check. The real reply script gets the 503 and puts the reply into its queue; one entry is there. A later delivery is not part of this proof.
